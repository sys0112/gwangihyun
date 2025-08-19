// static/js/pages/network/network.js
// 네트워크 모식도 편집기
// - 레이어별(노드/선) 객체 추가
// - 폴리라인 그리기/되돌리기/취소
// - 노드/선 이동, 노드 라벨/하천 라벨 이동·편집
// - 노드↔노드 연결(링크)
// - 줌(휠)/팬(스페이스+드래그 또는 중/우클릭 드래그)
// - Undo/Redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y)
// - PNG 내보내기

window.NetworkPage = {
  template: `
    <div style="display:flex;flex-direction:column;height:100vh;">
      <!-- ───────────────── 상단 툴바 ───────────────── -->
      <div style="padding:10px;border-bottom:1px solid #ccc;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <!-- 현재 작업 레이어 선택 + 객체 추가 -->
        <div style="display:flex;gap:8px;align-items:center;">
          <label style="font-size:12px;color:#666;">작업 레이어</label>
          <select v-model="selectedLayerId" style="height:28px;min-width:180px;">
            <option v-for="ly in layers" :key="ly.id" :value="ly.id">{{ ly.name }}</option>
          </select>
          <button class="btn btn-sm btn-primary" @click="addForSelectedLayer">
            {{ isSelectedLine ? '선(폴리라인) 시작' : '객체 추가' }}
          </button>
        </div>

        <!-- 연결 모드(노드↔노드) -->
        <button class="btn btn-sm btn-outline-dark" :class="{active:linkMode}" @click="toggleLinkMode">
          {{ linkMode ? '연결 취소' : '연결 모드(노드↔노드)' }}
        </button>

        <!-- 선택 삭제(선택 없으면 선택 레이어 전체 삭제) -->
        <button class="btn btn-sm btn-outline-danger" :disabled="!selectedId" @click="deleteSelected">선택 삭제</button>

        <!-- PNG로 내보내기 -->
        <button class="btn btn-sm btn-success" @click="exportPNG">PNG로 저장</button>
        <!-- SHP로 내보내기 -->
        <button class="btn btn-sm btn-outline-success" @click="exportSHP">SHP로 저장</button>
        <!-- SHP 불러오기 -->
        <button class="btn btn-sm btn-outline-primary" @click="importSHP">SHP 불러오기</button>

        <!-- 줌 컨트롤 -->
        <div style="margin-left:auto;display:flex;gap:6px;align-items:center;">
          <button class="btn btn-sm btn-light" @click="zoomBy(1/1.1)">−</button>
          <span style="min-width:56px;text-align:center;font-size:12px;color:#555;">{{ Math.round(zoomK*100) }}%</span>
          <button class="btn btn-sm btn-light" @click="zoomBy(1.1)">+</button>
          <button class="btn btn-sm btn-outline-secondary" @click="resetZoom">100%</button>
        </div>

        <!-- 폴리라인 그리는 중일 때만 표시: 점 되돌리기/취소 -->
        <div v-if="drawPathMode" style="display:flex;gap:6px;align-items:center;">
          <button class="btn btn-sm btn-outline-secondary" @click="undoDrawingPathStep">점 되돌리기</button>
          <button class="btn btn-sm btn-outline-danger" @click="cancelDrawingPath">그리기 취소</button>
        </div>
      </div>

      <div style="flex:1;display:flex;height:100%;">
        <!-- ───────────────── 좌측 레이어 패널 ───────────────── -->
        <div style="width:300px;border-right:1px solid #ddd;padding:10px;overflow:auto;">
          <!-- 레이어 카드: 체크(가시성), 아이콘, 이름, 객체 수 -->
          <div v-for="ly in layers" :key="ly.id"
               style="border:1px solid #e0e0e0;border-radius:8px;padding:8px 10px;margin-bottom:8px;background:#fafafa;">
            <div style="display:flex;align-items:center;gap:8px;">
              <input type="checkbox" v-model="ly.visible" />
              <!-- 미니 아이콘 (레이어 타입에 따라 간단 도형/선 표시) -->
              <svg width="24" height="20" style="flex:none">
                <template v-if="ly.kind==='line'">
                  <polyline points="2,16 9,5 22,12" fill="none"
                            :stroke="ly.stroke" :stroke-width="ly.strokeWidth"
                            :stroke-dasharray="ly.dashed?'6,4':null"/>
                  <defs>
                    <marker :id="'m-'+ly.id" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                      <path d="M 0 0 L 10 5 L 0 10 z" :fill="ly.stroke"></path>
                    </marker>
                  </defs>
                  <polyline v-if="ly.arrow" points="2,16 9,5 22,12" fill="none"
                            :stroke="ly.stroke" :stroke-width="ly.strokeWidth"
                            :marker-end="'url(#m-'+ly.id+')'"/>
                </template>
                <template v-else>
                  <!-- 노드형 레이어 모양 스케치 -->
                  <circle v-if="ly.shape==='circle' && !ly.hollow" cx="11" cy="10" r="7"
                          :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></circle>
                  <circle v-else-if="ly.shape==='circle' && ly.hollow" cx="11" cy="10" r="6"
                          fill="none" :stroke="ly.stroke" stroke-width="2"></circle>
                  <rect v-else-if="ly.shape==='rect'" x="3" y="4" width="16" height="12" rx="3" ry="3"
                        :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></rect>
                  <polygon v-else-if="ly.shape==='tri'" points="11,2 21,18 1,18"
                           :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></polygon>
                  <polygon v-else-if="ly.shape==='diamond'" points="11,2 22,10 11,18 2,10"
                           :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></polygon>
                  <g v-else-if="ly.shape==='star'">
                    <line x1="11" y1="3"  x2="11" y2="17" :stroke="ly.stroke" stroke-width="2"/>
                    <line x1="3"  y1="10" x2="19" y2="10" :stroke="ly.stroke" stroke-width="2"/>
                    <line x1="5"  y1="5"  x2="17" y2="15" :stroke="ly.stroke" stroke-width="2"/>
                    <line x1="17" y1="5"  x2="5"  y2="15" :stroke="ly.stroke" stroke-width="2"/>
                  </g>
                </template>
              </svg>
              <div style="flex:1;">{{ ly.name }}</div>
              <div style="font-size:12px;color:#555;">{{ layerCounts(ly).total }}</div>
            </div>
          </div>

          <!-- 간단 범례 -->
          <div style="border-top:1px dashed #ddd;margin-top:10px;padding-top:10px;">
            <div style="font-weight:600;margin-bottom:6px;">Legend</div>
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
              <span style="width:18px;height:3px;background:#00a7e1;display:inline-block;"></span> Rivers
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="width:12px;height:12px;border:1px solid #777;display:inline-block;"></span> Counties
            </div>
          </div>
        </div>

        <!-- ───────────────── 우측 SVG 캔버스 ───────────────── -->
        <div style="flex:1;position:relative;">
          <svg ref="svg" id="diagram"
               :width="'100%'" :height="'100%'"
               :style="svgStyle"
               @wheel.prevent="onSvgWheel"
               @contextmenu.prevent
               @mousedown="onSvgMouseDown" @mousemove="onSvgMouseMove" @mouseup="onSvgMouseUp" @dblclick="onSvgDblClick">
            <g :transform="viewportTransform">
              <!-- 공용 화살표 마커 -->
              <defs>
                <marker id="arrow" viewBox="0 0 10 10"
                        refX="10" refY="5"
                        markerWidth="8" markerHeight="8"
                        markerUnits="strokeWidth"
                        orient="auto">
                  <path d="M0,0 L10,5 L0,10 Z" fill="currentColor"/>
                </marker>
              </defs>

              <!-- ▸ 폴리라인(선 레이어) -->
              <g>
                <g v-for="p in visiblePaths" :key="p.id">
                  <polyline
                    :points="polyPoints(p)"
                    fill="none"
                    :stroke="layerOf(p.layerId).stroke"
                    :stroke-width="layerOf(p.layerId).strokeWidth"
                    :stroke-dasharray="layerOf(p.layerId).dashed ? '8,6' : null"
                    :marker-end="layerOf(p.layerId).arrow ? 'url(#arrow)' : null"
                    @mousedown.stop="onPathMouseDown(p, $event)"
                  />
                  <!-- 하천(ly_river) 또는 showLabel=true 인 레이어만 라벨 출력 -->
                  <g v-if="layerOf(p.layerId).showLabel || p.layerId === 'ly_river'"
                     :transform="'translate(' + pathLabelPos(p).x + ',' + pathLabelPos(p).y + ')'"
                     @mousedown.stop="onLabelMouseDown('path', p, $event)"
                     style="cursor:move;">
                    <!-- 완전투명 히트영역: 라벨 드래그/더블클릭 인식 향상 -->
                    <rect x="-70" y="-16" width="140" height="22"
                          fill="white" fill-opacity="0.001"
                          style="pointer-events:all"></rect>
                    <text text-anchor="middle" font-size="12"
                          :fill="layerOf(p.layerId).stroke">
                      {{ p.label || layerOf(p.layerId).name }}
                    </text>
                  </g>
                </g>
              </g>

              <!-- ▸ 노드(도형 레이어) + 라벨 -->
              <g v-for="nd in visibleNodes" :key="nd.id"
                 :transform="'translate('+nd.x+','+nd.y+')'"
                 @mousedown.stop="onNodeMouseDown(nd, $event)">
                <!-- 도형 -->
                <template v-if="nd.type==='rect'">
                  <rect :width="nd.w" :height="nd.h" :rx="8" :ry="8"
                        :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                        :stroke-width="nd.id===selectedId?2:layerOf(nd.layerId).strokeWidth"
                        :fill="layerOf(nd.layerId).fill"/>
                </template>
                <template v-else-if="nd.type==='tri'">
                  <polygon :points="'0,'+nd.h+' '+nd.w/2+',0 '+nd.w+','+nd.h"
                           :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                           :stroke-width="nd.id===selectedId?2:layerOf(nd.layerId).strokeWidth"
                           :fill="layerOf(nd.layerId).fill"/>
                </template>
                <template v-else-if="nd.type==='circle'">
                  <circle :cx="nd.w/2" :cy="nd.h/2" :r="Math.min(nd.w,nd.h)/2"
                          :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                          :stroke-width="nd.id===selectedId?2:layerOf(nd.layerId).strokeWidth"
                          :fill="nd.hollow? 'none' : layerOf(nd.layerId).fill"/>
                </template>
                <template v-else-if="nd.type==='diamond'">
                  <polygon :points="diamondPoints(nd.w, nd.h)"
                           :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                           :stroke-width="nd.id===selectedId?2:layerOf(nd.layerId).strokeWidth"
                           :fill="layerOf(nd.layerId).fill"/>
                </template>
                <template v-else-if="nd.type==='star'">
                  <g :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                     :stroke-width="nd.id===selectedId?2:layerOf(nd.layerId).strokeWidth"
                     fill="none">
                    <line :x1="nd.w/2" y1="0"     :x2="nd.w/2" :y2="nd.h"/>
                    <line x1="0"      :y1="nd.h/2" :x2="nd.w"  :y2="nd.h/2"/>
                    <line x1="2" y1="2" :x2="nd.w-2" :y2="nd.h-2"/>
                    <line :x1="nd.w-2" y1="2" x2="2" :y2="nd.h-2"/>
                  </g>
                </template>
                <template v-else-if="nd.type==='text'">
                  <text :x="nd.w/2" :y="nd.h/2" text-anchor="middle"
                        :fill="layerOf(nd.layerId).stroke" font-size="13" font-weight="600">{{ nd.label }}</text>
                </template>

                <!-- 노드 라벨(개별 드래그 가능: labelDx/labelDy) -->
                <template v-if="nd.type!=='text'">
                  <text
                    :x="nd.w/2 + (nd.labelDx||0)"
                    :y="labelY(nd) + (nd.labelDy||0)"
                    text-anchor="middle"
                    font-size="12"
                    style="cursor:text"
                    @mousedown.stop="onLabelMouseDown('node', nd, $event)">
                    {{ nd.label }}
                  </text>
                </template>
              </g>

              <!-- ▸ 링크(노드↔노드, 화살표/대시 등은 연결 레이어 스타일 사용) -->
              <g>
                <line
                  v-for="ln in visibleLinks" :key="ln.id"
                  :x1="linkEndpoints(ln).x1" :y1="linkEndpoints(ln).y1"
                  :x2="linkEndpoints(ln).x2" :y2="linkEndpoints(ln).y2"
                  :stroke="layerOf(ln.layerId)?.stroke || '#555'"
                  :style="{ color: layerOf(ln.layerId)?.stroke || '#555' }"
                  :stroke-width="layerOf(ln.layerId)?.strokeWidth || 2"
                  :stroke-dasharray="layerOf(ln.layerId)?.dashed ? '8,6' : null"
                  :marker-end="'url(#arrow)'"
                  @mousedown.stop="onLinkMouseDown(ln, $event)"
                />
              </g>
            </g>
          </svg>

          <!-- 인라인 라벨 편집 input (노드/하천 라벨 공용) -->
          <input v-if="editLabel.visible"
                 ref="labelInput"
                 :style="editLabelStyle"
                 v-model="editLabel.text"
                 @keydown.enter.prevent="applyLabel"
                 @blur="applyLabel"/>
        </div>
      </div>
    </div>
  `,

  data() {
    // 초기 레이어 정의 (선형: 하천만 showLabel=true)
    const L = [
      { id:'ly_river',  name:'하천',      kind:'line', stroke:'#00a7e1', strokeWidth:3, dashed:false, arrow:false, visible:true, showLabel:true },
      { id:'ly_dosu',   name:'도수',      kind:'line', stroke:'#2e7d32', strokeWidth:2, dashed:false, arrow:true , visible:true },
      { id:'ly_yuchul', name:'유출/침투', kind:'line', stroke:'#2e7d32', strokeWidth:2, dashed:true , arrow:false, visible:true },
      { id:'ly_chiip',  name:'취입수로',  kind:'line', stroke:'#e53935', strokeWidth:2, dashed:false, arrow:true , visible:true },
      { id:'ly_hoegwi', name:'회귀수',    kind:'line', stroke:'#e53935', strokeWidth:2, dashed:true , arrow:false, visible:true },

      // 노드 레이어들
      { id:'ly_resv',    name:'저수지',         kind:'node', shape:'tri',     fill:'#43a047', stroke:'#1b5e20', strokeWidth:2, visible:true },
      { id:'ly_ground',  name:'지하수',         kind:'node', shape:'rect',    fill:'#66bb6a', stroke:'#1b5e20', strokeWidth:2, visible:true },
      { id:'ly_miscsrc', name:'기타 공급원',    kind:'node', shape:'diamond', fill:'#00acc1', stroke:'#006064', strokeWidth:2, visible:true },
      { id:'ly_demand',  name:'수요처',         kind:'node', shape:'circle',  fill:'#e53935', stroke:'#b71c1c', strokeWidth:2, visible:true },
      { id:'ly_basin',   name:'소유역',         kind:'node', shape:'circle',  fill:'#1e88e5', stroke:'#0d47a1', strokeWidth:2, visible:true },
      { id:'ly_wwtp',    name:'하수처리장',     kind:'node', shape:'rect',    fill:'#8d6e63', stroke:'#4e342e', strokeWidth:2, visible:true },
      { id:'ly_hydro',   name:'수로식 발전소',  kind:'node', shape:'rect',    fill:'#90caf9', stroke:'#1565c0', strokeWidth:2, visible:true },
      { id:'ly_mrf',     name:'하천유지유량',   kind:'node', shape:'star',    fill:'none',    stroke:'#8e24aa', strokeWidth:2, visible:true },
      { id:'ly_gauge',   name:'유량관측소',     kind:'node', shape:'circle',  fill:'#ffffff', stroke:'#8e24aa', strokeWidth:2, visible:true, hollow:true },
    ];
    return {
      layers: L,
      selectedLayerId: L[0].id, // 기본 선택 레이어

      // 데이터 모델
      nodes: [],   // {id, type, x,y, w,h, label, layerId, labelDx?, labelDy?, hollow?}
      links: [],   // {id, from, to, layerId}
      paths: [],   // {id, layerId, points:[{x,y}], label?, labelPos?}
      seq: 1,      // 객체 id 시퀀스

      // 선택/드래그 상태
      selectedId: null,
      dragging: { type:null, id:null, dx:0, dy:0 }, // 객체 드래그(노드/경로)
      draggingLabel: { kind:null, id:null, sx:0, sy:0, startDx:0, startDy:0, startPos:null }, // 라벨 드래그

      // Undo/Redo 스택
      history: [],
      future: [],

      // 링크 모드(노드↔노드)
      linkMode:false, pendingFrom:null, linkModeLayerId:null,

      // 폴리라인 그리기 상태
      drawPathMode:false, drawingPathId:null,

      // 뷰포트(줌/팬)
      zoomK: 1, panX: 0, panY: 0,
      panDragging:false, panStart:{sx:0,sy:0,px:0,py:0},
      spaceDown:false,

      // 인라인 라벨 편집 상태
      editLabel: { visible:false, kind:null, id:null, text:'' },
    };
  },

  computed: {
    // 현재 선택된 레이어가 선형인지
    isSelectedLine() {
      const ly = this.layerOf(this.selectedLayerId);
      return ly && ly.kind === 'line';
    },

    // 가시 레이어의 노드/선/링크만 표시
    visibleNodes() {
      const vis = new Set(this.layers.filter(l=>l.visible).map(l=>l.id));
      return this.nodes.filter(n=>vis.has(n.layerId));
    },
    visiblePaths(){
      const vis = new Set(this.layers.filter(l=>l.visible).map(l=>l.id));
      return this.paths.filter(p=>vis.has(p.layerId));
    },
    visibleLinks(){
      const layerVis = new Set(this.layers.filter(l=>l.visible && l.kind==='line').map(l=>l.id));
      const presentNodeIds = new Set(this.nodes.map(n=>n.id));
      return this.links.filter(l =>
        layerVis.has(l.layerId) &&
        presentNodeIds.has(l.from) &&
        presentNodeIds.has(l.to)
      );
    },

    // SVG 전체 변환(팬+줌)
    viewportTransform(){ return `translate(${this.panX},${this.panY}) scale(${this.zoomK})`; },
    svgStyle(){
      const cursor = this.panDragging ? 'grabbing' : (this.spaceDown ? 'grab' : 'default');
      return `position:absolute;inset:0;background:#fff;user-select:none;cursor:${cursor};`;
    },

    // 인라인 라벨 인풋의 화면 좌표 스타일
    editLabelStyle() {
      if (!this.editLabel.visible) return {};
      if (this.editLabel.kind === 'node'){
        const nd = this.nodes.find(n => n.id === this.editLabel.id);
        if (!nd) return {};
        const baseY = this.labelBaseY(nd);
        const worldX = nd.x + nd.w/2 + (nd.labelDx||0);
        const worldY = nd.y + baseY   + (nd.labelDy||0);
        const left = this.panX + worldX * this.zoomK - 80;
        const top  = this.panY + worldY * this.zoomK - 12;
        return `position:absolute;left:${left}px;top:${top}px;width:160px;height:24px;border:1px solid #1976d2;border-radius:6px;padding:2px 6px;background:#fff;`;
      } else {
        const p = this.paths.find(pp => pp.id === this.editLabel.id);
        if (!p) return {};
        const pos = this.pathLabelPos(p);
        const left = this.panX + pos.x * this.zoomK - 80;
        const top  = this.panY + pos.y * this.zoomK - 12;
        return `position:absolute;left:${left}px;top:${top}px;width:160px;height:24px;border:1px solid #1976d2;border-radius:6px;padding:2px 6px;background:#fff;`;
      }
    },
  },

  mounted(){
    // 전역 키 이벤트 등록 + 초기 스냅샷 1회
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.pushHistory();
  },
  beforeUnmount(){
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  },

  methods: {
    /* ───────────── 유틸/헬퍼 ───────────── */

    onLinkMouseDown(ln, evt){ this.selectedId = ln.id; },

    layerOf(id){ return this.layers.find(l=>l.id===id) || {}; },

    // 레이어별 객체 수(노드+경로)
    layerCounts(ly){
      const ns = this.nodes.filter(n=>n.layerId===ly.id).length;
      const ps = this.paths.filter(p=>p.layerId===ly.id).length;
      return { total: ns + ps };
    },

    diamondPoints(w,h){ return `0,${h/2} ${w/2},0 ${w},${h/2} ${w/2},${h}`; },

    // 노드 라벨 기준선(y)
    labelBaseY(nd){ return (nd.type==='rect'? nd.h/2 : nd.type==='tri'? nd.h*0.7 : nd.h/2); },
    labelY(nd){ return this.labelBaseY(nd) + 4; },

    // 화면 좌표(evt) → SVG 월드 좌표
    toWorld(evt){
      const r = this.$refs.svg.getBoundingClientRect();
      const sx = evt.clientX - r.left, sy = evt.clientY - r.top;
      return { x: (sx - this.panX) / this.zoomK, y: (sy - this.panY) / this.zoomK };
    },
    ensureValidSelection(){
      // 현재 selectedId가 실제 객체를 가리키면 true
      if (this.selectedId) {
        if (this.nodeById(this.selectedId)) return true;
        if (this.paths.find(p => p.id === this.selectedId)) return true;
      }
      // 아니면 첫 노드 → 없으면 첫 경로 선택
      this.selectedId = this.nodes[0]?.id || this.paths[0]?.id || null;
      return !!this.selectedId;
    },

    /* ───────────── Undo/Redo 스냅샷 ───────────── */

    pushHistory(){
      // 현재 상태를 문자열 스냅샷으로 저장
      const snap = JSON.stringify({ nodes:this.nodes, paths:this.paths, links:this.links, seq:this.seq });
      this.history.push(snap);
      this.future = []; // 새로운 분기 → redo 비움
    },
    restoreFrom(snap){
      try{
        const s = JSON.parse(snap);
        this.nodes = s.nodes || [];
        this.paths = s.paths || [];
        this.links = s.links || [];
        this.seq   = s.seq   ?? this.seq;
      }catch(e){ console.warn('restore error', e); }
    },
    undoHistory(){
      if (!this.history.length) return;
      const current = JSON.stringify({ nodes:this.nodes, paths:this.paths, links:this.links, seq:this.seq });
      const prev = this.history.pop();         // 마지막 스냅샷
      this.future.push(current);               // 현재 상태는 redo로
      this.restoreFrom(prev);                  // 직전 스냅샷으로 복원
    },
    redoHistory(){
      if (!this.future.length) return;
      const current = JSON.stringify({ nodes:this.nodes, paths:this.paths, links:this.links, seq:this.seq });
      const next = this.future.pop();
      this.history.push(current);
      this.restoreFrom(next);
    },

    /* ───────────── 객체 추가(노드/폴리라인) ───────────── */

    addForSelectedLayer(){
      const ly = this.layerOf(this.selectedLayerId);
      if (!ly) return;

      if (ly.kind === 'node') {
        // 노드 생성
        this.pushHistory();
        const size = { rect:[88,44], tri:[96,52], circle:[36,36], diamond:[44,44], star:[32,32], text:[120,24] }[ly.shape || 'rect'] || [88,44];
        const [w,h] = size;
        const id='n'+(this.seq++);
        const x=120+Math.random()*200, y=100+Math.random()*160;

        const nd = { id, type:(ly.shape || 'rect'), x, y, w, h, label:'', layerId: ly.id, labelDx:0, labelDy:0 };
        if (ly.hollow) nd.hollow = true;
        this.nodes.push(nd);
        this.selectedId = id;
        this.$nextTick(()=> this.beginEditLabel('node', id));
      } else {
        // 선 그리기 시작/종료 토글
        if (!this.drawPathMode) {
          this.pushHistory();
          const id='p'+(this.seq++);
          this.paths.push({ id, layerId: ly.id, points:[], label:'' });
          this.drawingPathId=id; this.drawPathMode=true; this.selectedId=id;
        } else {
          this.finishDrawingPath();
        }
      }
    },

    /* ───────────── 노드/링크 조작 ───────────── */

    nodeById(id){ return this.nodes.find(n=>n.id===id) || null; },
    nodeCenter(id){
      const nd = this.nodes.find(n=>n.id===id); if(!nd) return {x:0,y:0};
      return { x: nd.x + nd.w/2, y: nd.y + this.labelBaseY(nd) };
    },

    onNodeMouseDown(nd,evt){
      // 연결 모드: 첫 클릭은 시작노드, 두 번째 클릭은 끝노드 → 링크 생성
      if (this.linkMode){
        if (!this.pendingFrom){
          this.pendingFrom=nd.id; this.selectedId=nd.id;
        } else if (this.pendingFrom!==nd.id){
          const lid = this.linkModeLayerId || 'ly_chiip'; // 연결선의 스타일 레이어
          this.pushHistory();
          const lidNew = 'l'+(this.seq++);
          this.links.push({ id: lidNew, from:this.pendingFrom, to:nd.id, layerId: lid });
          this.selectedId = lidNew;
          this.pendingFrom=null; this.linkMode=false;
          return;
        }
        return;
      }
      // 일반 드래그(노드 이동)
      const w = this.toWorld(evt);
      this.dragging={ type:'node', id:nd.id, dx:w.x - nd.x, dy:w.y - nd.y };
      this.selectedId=nd.id;
      if (evt.detail===2) this.beginEditLabel('node', nd.id);
    },

    // 선 끝점이 노드 테두리와 겹치지 않게 경계 보정
    boundaryDistance(nd, ux, uy){
      const rx = nd.w/2, ry = nd.h/2;
      if (nd.type === 'circle' || nd.hollow) return Math.min(rx, ry);
      if (nd.type === 'rect'){
        const sx = ux === 0 ? Infinity : rx / Math.abs(ux);
        const sy = uy === 0 ? Infinity : ry / Math.abs(uy);
        return Math.min(sx, sy);
      }
      if (nd.type === 'diamond'){
        const a = rx, b = ry;
        return 1 / (Math.abs(ux)/a + Math.abs(uy)/b);
      }
      if (nd.type === 'tri'){ return Math.max(rx, ry) * 0.9; }
      return Math.min(rx, ry);
    },
    linkEndpoints(ln){
      const from = this.nodeById(ln.from);
      const to   = this.nodeById(ln.to);
      if (!from || !to) return {x1:0,y1:0,x2:0,y2:0};

      const c1 = { x: from.x + from.w/2, y: from.y + this.labelBaseY(from) };
      const c2 = { x: to.x   + to.w/2,   y: to.y   + this.labelBaseY(to)   };

      const dx = c2.x - c1.x, dy = c2.y - c1.y;
      const L  = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;

      const dFrom = this.boundaryDistance(from,  ux,  uy);
      const dTo   = this.boundaryDistance(to,   -ux, -uy);

      const pad = (this.layerOf(from.layerId).strokeWidth || 2) + 4;
      const maxTrim = Math.max(0, (L - 2) / 2);

      const trimStart = Math.min(dFrom, maxTrim);
      const trimEnd   = Math.min(dTo + pad, maxTrim);

      return { x1: c1.x + ux * trimStart, y1: c1.y + uy * trimStart,
               x2: c2.x - ux * trimEnd,   y2: c2.y - uy * trimEnd };
    },

    /* ───────────── 폴리라인(경로) ───────────── */

    polyPoints(p){ return p.points.map(pt=>`${pt.x},${pt.y}`).join(' '); },

    onPathMouseDown(p, evt){
      // 경로 전체 드래그(점 좌표를 통째로 이동)
      const w = this.toWorld(evt);
      this.dragging = { type:'path', id:p.id, dx:w.x, dy:w.y };
      this.selectedId = p.id;

      // 더블클릭 시 라벨 편집(하천 등 라벨 표시 레이어만)
      if (evt.detail === 2 && this.layerOf(p.layerId).showLabel) {
        this.beginEditLabel('path', p.id);
      }
    },

    // 그리기 종료(스냅샷 1회)
    finishDrawingPath(){ this.drawPathMode=false; this.drawingPathId=null; this.pushHistory(); },

    /* ───────────── 마우스(팬/드래그)/휠(줌) ───────────── */

    onSvgMouseDown(evt){
      // 중/우클릭 → 팬 시작
      if (evt.button===1 || evt.button===2){
        this.panDragging = true;
        const r = this.$refs.svg.getBoundingClientRect();
        this.panStart = { sx: evt.clientX - r.left, sy: evt.clientY - r.top, px: this.panX, py: this.panY };
        return;
      }
      // 스페이스 누른 채 좌클릭 → 팬 시작
      if (evt.button===0 && this.spaceDown){
        this.panDragging = true;
        const r = this.$refs.svg.getBoundingClientRect();
        this.panStart = { sx: evt.clientX - r.left, sy: evt.clientY - r.top, px: this.panX, py: this.panY };
        return;
      }
      // 빈 배경 클릭 → 선택 해제 + 팬 시작
      if (evt.button===0 && evt.target===this.$refs.svg && !this.drawPathMode){
        this.selectedId=null;
        this.panDragging = true;
        const r = this.$refs.svg.getBoundingClientRect();
        this.panStart = { sx: evt.clientX - r.left, sy: evt.clientY - r.top, px: this.panX, py: this.panY };
        return;
      }

      // 그리기 중이면 점 추가
      if (evt.target===this.$refs.svg && !this.drawPathMode) this.selectedId=null;
      if (this.drawPathMode && this.drawingPathId){
        const w = this.toWorld(evt);
        const p=this.paths.find(pp=>pp.id===this.drawingPathId); p?.points.push({x:w.x,y:w.y});
      }
    },

    onSvgMouseMove(evt){
      // 팬 중이면 뷰포트 이동
      if (this.panDragging){
        const r = this.$refs.svg.getBoundingClientRect();
        const sx = evt.clientX - r.left, sy = evt.clientY - r.top;
        this.panX = this.panStart.px + (sx - this.panStart.sx);
        this.panY = this.panStart.py + (sy - this.panStart.sy);
        return;
      }

      // 라벨 드래그(객체 이동과 독립)
      if (this.draggingLabel.kind){
        const w = this.toWorld(evt);
        const dx = w.x - this.draggingLabel.sx;
        const dy = w.y - this.draggingLabel.sy;
        this.draggingLabel.moved = true;

        if (this.draggingLabel.kind === 'node'){
          const nd = this.nodes.find(n=>n.id===this.draggingLabel.id);
          if (nd){ nd.labelDx = this.draggingLabel.startDx + dx;
                   nd.labelDy = this.draggingLabel.startDy + dy; }
        } else {
          const p = this.paths.find(pp=>pp.id===this.draggingLabel.id);
          if (p && p.labelPos){ p.labelPos.x = this.draggingLabel.startPos.x + dx;
                                p.labelPos.y = this.draggingLabel.startPos.y + dy; }
        }
        return;
      }

      // 객체 드래그(노드/경로)
      if (!this.dragging.id) return;
      const w = this.toWorld(evt);
      if (this.dragging.type==='node'){
        const nd=this.nodes.find(n=>n.id===this.dragging.id);
        if (nd){ nd.x = w.x - this.dragging.dx; nd.y = w.y - this.dragging.dy; this.dragging.moved = true; }
      } else if (this.dragging.type==='path'){
        const p=this.paths.find(pp=>pp.id===this.dragging.id);
        if (p){
          const ox = w.x - this.dragging.dx, oy = w.y - this.dragging.dy;
          p.points.forEach(pt=>{ pt.x+=ox; pt.y+=oy; });
          this.dragging.dx = w.x; this.dragging.dy = w.y;
          this.dragging.moved = true;
        }
      }
    },

    onSvgMouseUp(){
      // 드래그 종료: 이동이 있었다면 스냅샷 저장
      const movedObj = this.dragging.moved;
      const movedLabel = this.draggingLabel.moved;
      this.dragging={ type:null, id:null, dx:0, dy:0, moved:false };
      this.panDragging=false;
      if (movedObj || movedLabel) this.pushHistory();
      this.draggingLabel = { kind:null, id:null, sx:0, sy:0, startDx:0, startDy:0, startPos:null, moved:false };
    },

    onSvgDblClick(){ if (this.drawPathMode) this.finishDrawingPath(); },

    onSvgWheel(evt){
      // 마우스 위치 기준 줌
      const factor = (evt.deltaY>0)? (1/1.1) : 1.1;
      this.zoomAtPointer(factor, evt);
    },
    zoomBy(factor){
      // 중앙 기준 줌 버튼
      const r = this.$refs.svg.getBoundingClientRect();
      const fakeEvt = { clientX: r.left + r.width/2, clientY: r.top + r.height/2 };
      this.zoomAtPointer(factor, fakeEvt);
    },
    resetZoom(){ this.zoomK=1; this.panX=0; this.panY=0; },
    zoomAtPointer(factor, evt){
      const newK = Math.max(0.3, Math.min(5, this.zoomK * factor));
      const r = this.$refs.svg.getBoundingClientRect();
      const sx = evt.clientX - r.left, sy = evt.clientY - r.top;
      const wx = (sx - this.panX) / this.zoomK;
      const wy = (sy - this.panY) / this.zoomK;
      this.zoomK = newK;
      this.panX = sx - wx * this.zoomK;
      this.panY = sy - wy * this.zoomK;
    },

    /* ───────────── 라벨 편집/드래그 ───────────── */

    // 폴리라인 라벨 위치(지정값 있으면 사용, 없으면 평균점)
    pathLabelPos(p){
      if (p.labelPos && Number.isFinite(p.labelPos.x) && Number.isFinite(p.labelPos.y)) return p.labelPos;
      const pts = p.points || [];
      if (!pts.length) return {x:0, y:0};
      let x=0,y=0; for (const pt of pts){ x+=pt.x; y+=pt.y; }
      const n = pts.length;
      return { x: x/n, y: y/n - 6 };
    },

    // 라벨 드래그 시작 (객체 드래그와 분리)
    onLabelMouseDown(kind, obj, evt){
      const w = this.toWorld(evt);
      this.dragging = { type:null, id:null, dx:0, dy:0, moved:false }; // 객체 드래그 끔(라벨만)

      if (kind === 'node'){
        const nd = obj;
        this.selectedId = nd.id;
        this.draggingLabel = {
          kind:'node', id: nd.id,
          sx: w.x, sy: w.y,
          startDx: nd.labelDx||0,
          startDy: nd.labelDy||0,
          startPos: null,
          moved:false
        };
      } else {
        const p = obj;
        this.selectedId = p.id;
        const pos = this.pathLabelPos(p);
        this.draggingLabel = {
          kind:'path', id: p.id,
          sx: w.x, sy: w.y,
          startDx: 0, startDy: 0,
          startPos: { x: pos.x, y: pos.y },
          moved:false
        };
        if (!p.labelPos) p.labelPos = { x: pos.x, y: pos.y };
      }
    },

    // 라벨 인라인 편집 시작
    beginEditLabel(kind, id){
      if (kind === 'node'){
        const nd=this.nodes.find(n=>n.id===id); if(!nd) return;
        this.editLabel={ visible:true, kind:'node', id, text:nd.label||'' };
      } else {
        const p=this.paths.find(pp=>pp.id===id); if(!p) return;
        if (!this.layerOf(p.layerId).showLabel) return; // 하천 외엔 편집 열지 않음
        this.editLabel={ visible:true, kind:'path', id,
          text:(p.label || this.layerOf(p.layerId).name || '') };
      }
      this.$nextTick(()=> this.$refs.labelInput?.focus());
    },

    // 라벨 인라인 편집 적용
    applyLabel(){
      const {kind, id, text} = this.editLabel;
      this.pushHistory();
      if (kind === 'node'){
        const nd=this.nodes.find(n=>n.id===id); if (nd) nd.label=text;
      } else if (kind === 'path'){
        const p=this.paths.find(pp=>pp.id===id); if (p) p.label=text;
      }
      this.editLabel={ visible:false, kind:null, id:null, text:'' };
    },

    /* ───────────── 링크/삭제 ───────────── */

    toggleLinkMode(){
      this.linkMode = !this.linkMode;
      this.pendingFrom = null;
      const ly = this.layerOf(this.selectedLayerId);
      this.linkModeLayerId = (ly && ly.kind==='line') ? ly.id : null;
    },

    deleteSelected(){
      // 선택 없음 → 현재 선택 레이어의 모든 객체 삭제
      if (!this.selectedId){
        const lyId = this.selectedLayerId; if (!lyId) return;
        this.pushHistory();
        const removedNodeIds = new Set(this.nodes.filter(n=>n.layerId===lyId).map(n=>n.id));
        this.nodes = this.nodes.filter(n => n.layerId !== lyId);
        this.paths = this.paths.filter(p => p.layerId !== lyId);
        this.links = this.links.filter(l => !removedNodeIds.has(l.from) && !removedNodeIds.has(l.to));
        return;
      }

      // 개별 선택 삭제(노드/경로/링크)
      const id = this.selectedId;
      this.pushHistory();
      this.nodes = this.nodes.filter(n => n.id !== id);
      this.paths = this.paths.filter(p => p.id !== id);
      this.links = this.links.filter(l => l.id !== id && l.from !== id && l.to !== id);

      this.selectedId = null;
      this.pendingFrom = null;
      this.linkMode = false;
    },

    /* ───────────── 키보드 단축키 ───────────── */

    onKeyDown(e){
      console.log('keydown', e.key, e.code, e.keyCode, 'selected:', this.selectedId);
      if (e.code === 'Space'){ this.spaceDown = true; e.preventDefault(); }

      // Backspace는 라벨 인풋 안에서만 동작; 그 외에는 무시(선/점에 영향 X)
      if (e.key === 'Backspace'){
        if (this.editLabel.visible) return; // 인풋에서 텍스트 삭제 허용
        e.preventDefault();                 // 그 외 기본동작 차단
        return;
      }

      // 전역 Undo/Redo (OS 공통)
      const isUndo = (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase()==='z';
      const isRedo = (e.ctrlKey || e.metaKey) && ((e.shiftKey && e.key.toLowerCase()==='z') || e.key.toLowerCase()==='y');

      if (isUndo){
        e.preventDefault();
        if (this.drawPathMode) this.undoDrawingPathStep(); // 그리기 중엔 점 되돌리기
        else this.undoHistory();
        return;
      }
      if (isRedo){
        e.preventDefault();
        this.redoHistory();
        return;
      }

      // 그리기 중 기타 키
      if (this.drawPathMode){
        if (e.key === 'Escape'){ e.preventDefault(); this.cancelDrawingPath(); return; }
      }

      if (this.editLabel.visible) return;

      // F2: 선택 대상 라벨 편집(노드 또는 하천 라벨)
      const isF2 = (e.key === 'F2' || e.code === 'F2' || e.keyCode === 113);
      if (isF2){
        e.preventDefault();
        if (!this.ensureValidSelection()) return;
        const nd = this.nodeById(this.selectedId);
        if (nd) this.beginEditLabel('node', this.selectedId);
        else {
          const p = this.paths.find(pp=>pp.id===this.selectedId);
          if (p && (this.layerOf(p.layerId).showLabel || p.layerId==='ly_river'))
            this.beginEditLabel('path', this.selectedId);
        }
        return;
      }  

      // Delete: 삭제(선택 없으면 선택 레이어 전체 삭제)
      if (e.key === 'Delete'){
        e.preventDefault();
        this.deleteSelected();
      }
    },

    onKeyUp(e){ if (e.code === 'Space') this.spaceDown = false; },

    // 폴리라인 점 되돌리기(그리기 중에만; Backspace는 쓰지 않음)
    undoDrawingPathStep(){
      if (!this.drawPathMode || !this.drawingPathId) return;
      const p = this.paths.find(pp=>pp.id===this.drawingPathId);
      if (!p) return;
      p.points.pop();
    },
    cancelDrawingPath(){
      if (!this.drawPathMode || !this.drawingPathId) return;
      // 점이 하나도 없을 때는 빈 경로 제거
      const idx = this.paths.findIndex(pp=>pp.id===this.drawingPathId);
      if (idx >= 0 && this.paths[idx].points.length === 0){
        this.paths.splice(idx,1);
      }
      this.drawPathMode=false; this.drawingPathId=null;
    },

    /* ───────────── PNG로 내보내기 ───────────── */

    exportPNG(){
      const svgEl=this.$refs.svg, rect=svgEl.getBoundingClientRect();
      // SVG 복제해 일정 크기로 serialize → 이미지화 → 캔버스에 그려 PNG DataURL로 다운로드
      const clone=svgEl.cloneNode(true); clone.setAttribute('width',rect.width); clone.setAttribute('height',rect.height); clone.style.background='#fff';
      const svgData=new XMLSerializer().serializeToString(clone);
      const url=URL.createObjectURL(new Blob([svgData],{type:'image/svg+xml;charset=utf-8'}));
      const img=new Image();
      img.onload=()=>{
        const canvas=document.createElement('canvas'); canvas.width=rect.width; canvas.height=rect.height;
        const ctx=canvas.getContext('2d'); ctx.drawImage(img,0,0); URL.revokeObjectURL(url);
        const a=document.createElement('a'); a.href=canvas.toDataURL('image/png'); a.download='diagram.png';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      }; img.src=url;
    },

    /* ───────────── SHP로 내보내기 ───────────── */
    exportSHP(){
      // 1) 노드 → POINT (중심 좌표 사용)
      const pointFeatures = this.nodes.map(nd => {
        const x = nd.x + nd.w/2;
        const y = nd.y + this.labelBaseY(nd);
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [x, y] },
          properties: {
            id: nd.id,
            layerId: nd.layerId,
            type: nd.type,
            label: nd.label ?? ''
          }
        };
      });

      // 2) 경로(paths) → LINESTRING
      const lineFeaturesFromPaths = this.paths
        .filter(p => (p.points && p.points.length >= 2))
        .map(p => ({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: p.points.map(pt => [pt.x, pt.y])
          },
          properties: {
            id: p.id,
            layerId: p.layerId,
            label: p.label ?? '',
            kind: 'path'
          }
        }));

      // 3) 링크(노드↔노드) → LINESTRING
      const nodeById = id => this.nodes.find(n => n.id === id);
      const lineFeaturesFromLinks = this.links
        .map(ln => {
          const a = nodeById(ln.from), b = nodeById(ln.to);
          if (!a || !b) return null;
          const ax = a.x + a.w/2, ay = a.y + this.labelBaseY(a);
          const bx = b.x + b.w/2, by = b.y + this.labelBaseY(b);
          return {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: [[ax, ay], [bx, by]] },
            properties: {
              id: ln.id,
              layerId: ln.layerId,
              from: ln.from,
              to: ln.to,
              kind: 'link'
            }
          };
        })
        .filter(Boolean);

      const pointsGeoJSON = {
        type: 'FeatureCollection',
        name: 'nodes',
        crs: { type: 'name', properties: { name: 'LOCAL_CS Canvas Units' } },
        features: pointFeatures
      };
      const linesGeoJSON = {
        type: 'FeatureCollection',
        name: 'lines',
        crs: { type: 'name', properties: { name: 'LOCAL_CS Canvas Units' } },
        features: [...lineFeaturesFromPaths, ...lineFeaturesFromLinks]
      };

      // Electron IPC 호출 → 메인 프로세스가 Shapefile ZIP 저장
      window.ShapefileAPI.exportEditedShapefile({ pointsGeoJSON, linesGeoJSON })
        .catch(err => alert('SHP 저장 중 오류: ' + (err?.message || err)));
    },
    /* ───────────── SHP 불러오기 ───────────── */
    fitToContent(){
      // 1) 바운딩 박스 계산
      let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;

      // 노드: 도형 외곽
      this.nodes.forEach(nd => {
        minX = Math.min(minX, nd.x);
        minY = Math.min(minY, nd.y);
        maxX = Math.max(maxX, nd.x + nd.w);
        maxY = Math.max(maxY, nd.y + nd.h);
      });

      // 경로: 각 점
      this.paths.forEach(p => {
        (p.points||[]).forEach(pt => {
          minX = Math.min(minX, pt.x);
          minY = Math.min(minY, pt.y);
          maxX = Math.max(maxX, pt.x);
          maxY = Math.max(maxY, pt.y);
        });
      });

      // 링크: 양끝 노드의 중심점
      this.links.forEach(ln => {
        const from = this.nodes.find(n=>n.id===ln.from);
        const to   = this.nodes.find(n=>n.id===ln.to);
        if (!from || !to) return;
        const c1 = { x: from.x + from.w/2, y: from.y + this.labelBaseY(from) };
        const c2 = { x: to.x   + to.w/2,   y: to.y   + this.labelBaseY(to)   };
        minX = Math.min(minX, c1.x, c2.x);
        minY = Math.min(minY, c1.y, c2.y);
        maxX = Math.max(maxX, c1.x, c2.x);
        maxY = Math.max(maxY, c1.y, c2.y);
      });

      if (!isFinite(minX) || !isFinite(minY) || !isFinite(maxX) || !isFinite(maxY)) {
        // 비어있으면 리셋만
        this.resetZoom();
        return;
      }

      // 2) 패딩과 크기
      const padding = 40;
      const bboxW = Math.max(1, (maxX - minX));
      const bboxH = Math.max(1, (maxY - minY));

      const svgEl = this.$refs.svg;
      const r = svgEl.getBoundingClientRect();
      const viewW = Math.max(1, r.width  - padding*2);
      const viewH = Math.max(1, r.height - padding*2);

      // 3) 스케일과 팬 계산
      const k = Math.min(viewW / bboxW, viewH / bboxH);
      this.zoomK = Math.max(0.3, Math.min(5, k));

      // 왼쪽 위가 (minX, minY) 가 되도록 pan, 패딩 반영
      this.panX = padding - minX * this.zoomK;
      this.panY = padding - minY * this.zoomK;
    },
    async importSHP(){
      try {
        const res = await window.ShapefileAPI.loadShapefileZip(); // 파일선택 다이얼로그가 뜸
        if (!res?.ok) return;

        const nodesFC = res.nodesGeoJSON || { type:'FeatureCollection', features:[] };
        const linesFC = res.linesGeoJSON || { type:'FeatureCollection', features:[] };

        // ── 레이어 헬퍼: 존재하지 않는 layerId를 현재 레이어로 매핑
        const nodeLayers = this.layers.filter(l => l.kind === 'node');
        const lineLayers = this.layers.filter(l => l.kind === 'line');
        const firstNodeLayerId = nodeLayers[0]?.id || 'ly_resv';
        const firstLineLayerId = lineLayers[0]?.id || 'ly_river';
        const hasLayer = (id) => !!this.layers.find(l => l.id === id);
        const mapNodeLayer = (id) => hasLayer(id) ? id : firstNodeLayerId;
        const mapLineLayer = (id) => hasLayer(id) ? id : firstLineLayerId;

        // 1) nodes: POINT → our node model 복원
        //    저장 시 centerX, centerY로 썼으므로, 복원 시 x,y(좌상단)는 중심에서 역산
        //    w,h는 타입별 기본값을 사용
        const sizeMap = { rect:[88,44], tri:[96,52], circle:[36,36], diamond:[44,44], star:[32,32], text:[120,24] };

        const importedNodes = (nodesFC.features || [])
          .filter(f => f?.geometry?.type === 'Point')
          .map(f => {
            const [cx, cy] = f.geometry.coordinates;
            const p = f.properties || {};
            const type = p.type || 'rect';
            const layerId = mapNodeLayer(p.layerId || firstNodeLayerId);
            const label = p.label || '';
            const id = p.id || ('n' + Math.random().toString(36).slice(2,8));

            const [w,h] = sizeMap[type] || [88,44];

            // labelBaseY와 동일한 로직 필요 (노드 중심 y = y + labelBaseY)
            const labelBaseY = (ndType, height) => {
              if (ndType === 'rect') return height/2;
              if (ndType === 'tri')  return height*0.7;
              // circle/diamond/star/text 기본
              return height/2;
            };
            const by = labelBaseY(type, h);

            const x = cx - w/2;
            const y = cy - by;

            // hollow는 저장시 circle hollow만 true였을 수 있음
            const hollow = p.hollow ? true : undefined;

            return { id, type, x, y, w, h, label, layerId, labelDx:0, labelDy:0, ...(hollow ? {hollow:true}: {}) };
          });

        // 2) lines: LINESTRING → paths/links 분배
        //    저장 시 properties.kind = 'path' | 'link'
        //    link는 properties.from / to 있었음 → 그대로 복원 시도
        const importedPaths = [];
        const importedLinks = [];

        (linesFC.features || []).forEach(f => {
          if (f?.geometry?.type !== 'LineString') return;
          const coords = f.geometry.coordinates || [];
          const prop = f.properties || {};
          const layerId = mapLineLayer(prop.layerId || firstLineLayerId);
          if (prop.kind === 'link') {
            // 링크: from/to가 있으면 그대로 사용
            if (prop.from && prop.to) {
              importedLinks.push({
                id: prop.id || ('l' + Math.random().toString(36).slice(2,8)),
                from: prop.from,
                to: prop.to,
                layerId
              });
            }
          } else {
            // 경로: points로 변환
            const points = coords.map(([x,y]) => ({x,y}));
            importedPaths.push({
              id: prop.id || ('p' + Math.random().toString(36).slice(2,8)),
              layerId,
              points,
              label: prop.label || '',
              // labelPos는 없으면 자동계산되므로 생략
            });
          }
        });

        // 3) 상태에 반영 (Undo 스냅샷 포함)
        this.pushHistory();
        this.nodes = importedNodes;
        this.paths = importedPaths;
        this.links = importedLinks;
        console.log('[SHP] imported counts:', this.nodes.length, this.paths.length, this.links.length);
        this.selectedId = this.nodes[0]?.id || this.paths[0]?.id || null;
        this.seq = 1 + Math.max(
          0,
          ...this.nodes.map(n => parseInt(String(n.id).replace(/\D/g,''))||0),
          ...this.paths.map(p => parseInt(String(p.id).replace(/\D/g,''))||0),
          ...this.links.map(l => parseInt(String(l.id).replace(/\D/g,''))||0)
        );

        // ── 관련 레이어 가시성 ON
        const usedLayerIds = new Set([
          ...this.nodes.map(n => n.layerId),
          ...this.paths.map(p => p.layerId),
          ...this.links.map(l => l.layerId),
        ]);
        this.layers.forEach(ly => { if (usedLayerIds.has(ly.id)) ly.visible = true; });

        // (선택) 링크 ID 자동수선: from/to가 없는 경우, 가장 가까운 노드를 찾아 매칭
        this.links = this.links.map(ln => {
          const hasFrom = this.nodes.some(n=>n.id===ln.from);
          const hasTo   = this.nodes.some(n=>n.id===ln.to);
          if (hasFrom && hasTo) return ln;
          // 좌표가 없으니 근접 매칭은 어려움 → 우선 존재하는 첫 두 노드로 연결
          if (this.nodes.length >= 2){
            return { ...ln, from: this.nodes[0].id, to: this.nodes[1].id };
          }
          return ln;
        });

        // ── 뷰 맞춤
        await this.$nextTick();
        this.fitToContent();

        // 첫 스냅샷
        this.pushHistory();
        alert('SHP 불러오기 완료');
      } catch (err) {
        console.error(err);
        alert('SHP 불러오기 중 오류: ' + (err?.message || err));
      }
    },
  },
};
