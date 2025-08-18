// static/js/pages/network/network.js
// 좌측: 고정 레이어(체크박스, 아이콘, 이름, 개수만)
// 상단: "작업 레이어" 드롭다운 + [객체 추가] (노드형이면 노드 생성+즉시 이름편집, 선형이면 선 그리기 모드 시작)
// 확대/축소/이동, F2/더블클릭 라벨 편집 지원

window.NetworkPage = {
  template: `
    <div style="display:flex;flex-direction:column;height:100vh;">
      <!-- 툴바 -->
      <div style="padding:10px;border-bottom:1px solid #ccc;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <div style="display:flex;gap:8px;align-items:center;">
          <label style="font-size:12px;color:#666;">작업 레이어</label>
          <select v-model="selectedLayerId" style="height:28px;min-width:180px;">
            <option v-for="ly in layers" :key="ly.id" :value="ly.id">{{ ly.name }}</option>
          </select>
          <button class="btn btn-sm btn-primary" @click="addForSelectedLayer">
            {{ isSelectedLine ? '선(폴리라인) 시작' : '객체 추가' }}
          </button>
        </div>

        <button class="btn btn-sm btn-outline-dark" :class="{active:linkMode}" @click="toggleLinkMode">
          {{ linkMode ? '연결 취소' : '연결 모드(노드↔노드)' }}
        </button>

        <button class="btn btn-sm btn-outline-danger" :disabled="!selectedId" @click="deleteSelected">선택 삭제</button>
        <button class="btn btn-sm btn-success" @click="exportPNG">PNG로 저장</button>

        <!-- 줌 컨트롤 -->
        <div style="margin-left:auto;display:flex;gap:6px;align-items:center;">
          <button class="btn btn-sm btn-light" @click="zoomBy(1/1.1)">−</button>
          <span style="min-width:56px;text-align:center;font-size:12px;color:#555;">{{ Math.round(zoomK*100) }}%</span>
          <button class="btn btn-sm btn-light" @click="zoomBy(1.1)">+</button>
          <button class="btn btn-sm btn-outline-secondary" @click="resetZoom">100%</button>
        </div>

        <!-- 그리기 도중 컨트롤 -->
        <div v-if="drawPathMode" style="display:flex;gap:6px;align-items:center;">
          <button class="btn btn-sm btn-outline-secondary" @click="undoDrawingPathStep">점 되돌리기</button>
          <button class="btn btn-sm btn-outline-danger" @click="cancelDrawingPath">그리기 취소</button>
        </div>
      </div>

      <div style="flex:1;display:flex;height:100%;">
        <!-- 좌측: 레이어 패널(체크박스/모형/이름/개수) -->
        <div style="width:300px;border-right:1px solid #ddd;padding:10px;overflow:auto;">
          <div v-for="ly in layers" :key="ly.id"
               style="border:1px solid #e0e0e0;border-radius:8px;padding:8px 10px;margin-bottom:8px;background:#fafafa;">
            <div style="display:flex;align-items:center;gap:8px;">
              <input type="checkbox" v-model="ly.visible" />
              <!-- 미니 아이콘 -->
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

          <!-- 하단 소범례 -->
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

        <!-- 우측: SVG 캔버스 -->
        <div style="flex:1;position:relative;">
          <svg ref="svg" id="diagram"
               :width="'100%'" :height="'100%'"
               :style="svgStyle"
               @wheel.prevent="onSvgWheel"
               @contextmenu.prevent
               @mousedown="onSvgMouseDown" @mousemove="onSvgMouseMove" @mouseup="onSvgMouseUp" @dblclick="onSvgDblClick">
            <g :transform="viewportTransform">
              <!-- 공용 화살표 -->
              <defs>
                <marker id="arrow" viewBox="0 0 10 10"
                        refX="10" refY="5"
                        markerWidth="8" markerHeight="8"
                        markerUnits="strokeWidth"
                        orient="auto">
                  <path d="M0,0 L10,5 L0,10 Z" fill="currentColor"/>
                </marker>
              </defs>

              <!-- 폴리라인 -->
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

                  <!-- ⬇ 하천(ly_river)만 라벨 보이게 -->
                  <g v-if="layerOf(p.layerId).showLabel || p.layerId === 'ly_river'"
                    :transform="'translate(' + pathLabelPos(p).x + ',' + pathLabelPos(p).y + ')'"
                    @mousedown.stop="onLabelMouseDown('path', p, $event)"
                    style="cursor:move;">
                    <!-- 히트영역: 완전투명(클릭 가능) -->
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

              <!-- 노드 -->
              <g v-for="nd in visibleNodes" :key="nd.id"
                 :transform="'translate('+nd.x+','+nd.y+')'"
                 @mousedown.stop="onNodeMouseDown(nd, $event)">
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
                <template v-if="nd.type!=='text'">
                  <text
                    :x="nd.w/2 + (nd.labelDx||0)"
                    :y="labelY(nd) + (nd.labelDy||0)"
                    text-anchor="middle"
                    font-size="12"
                    style="cursor:text"
                    @mousedown.stop="onLabelMouseDown('node', nd, $event)"
                  >
                    {{ nd.label }}
                  </text>
                </template>
              </g>

              <!-- 링크(노드↔노드) -->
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

          <!-- 라벨 인라인 편집 -->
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
    // 스크린샷과 동일한 이름·모형 프리셋
    const L = [
      // 선형
      { id:'ly_river',  name:'하천',      kind:'line', stroke:'#00a7e1', strokeWidth:3, dashed:false, arrow:false, visible:true, showLabel:true },
      { id:'ly_dosu',   name:'도수',      kind:'line', stroke:'#2e7d32', strokeWidth:2, dashed:false, arrow:true , visible:true },
      { id:'ly_yuchul', name:'유출/침투', kind:'line', stroke:'#2e7d32', strokeWidth:2, dashed:true , arrow:false, visible:true },
      { id:'ly_chiip',  name:'취입수로',  kind:'line', stroke:'#e53935', strokeWidth:2, dashed:false, arrow:true , visible:true },
      { id:'ly_hoegwi', name:'회귀수',    kind:'line', stroke:'#e53935', strokeWidth:2, dashed:true , arrow:false, visible:true },

      // 노드형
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
      selectedLayerId: L[0].id,

      // 데이터
      nodes: [],   // {id,type(모양),x,y,w,h,label,layerId,hollow?}
      links: [],   // {id,from,to}
      paths: [],   // {id,layerId,points:[{x,y}]}
      seq: 1,

      // 상태
      selectedId: null,
      dragging: { type:null, id:null, dx:0, dy:0 },
      draggingLabel: { kind:null, id:null, sx:0, sy:0, startDx:0, startDy:0, startPos:null },
      history: [],  
      future: [], 
      linkMode:false, pendingFrom:null,
      linkModeLayerId:null,

      drawPathMode:false, drawingPathId:null,

      // 줌/팬
      zoomK: 1, panX: 0, panY: 0,
      panDragging:false, panStart:{sx:0,sy:0,px:0,py:0},
      spaceDown:false,
      // 라벨 편집
      editLabel: { visible:false, kind:null, id:null, text:'' },
    };
  },

  computed: {
    isSelectedLine() {
      const ly = this.layerOf(this.selectedLayerId);
      return ly && ly.kind === 'line';
    },

    visibleNodes() {
      const vis = new Set(this.layers.filter(l=>l.visible).map(l=>l.id));
      return this.nodes.filter(n=>vis.has(n.layerId));
    },
    visiblePaths(){
      const vis = new Set(this.layers.filter(l=>l.visible).map(l=>l.id));
      return this.paths.filter(p=>vis.has(p.layerId));
    },
    visibleLinks(){
      const vis = new Set(this.visibleNodes.map(n=>n.id));
      return this.links.filter(l => vis.has(l.from) && vis.has(l.to));
    },

    viewportTransform(){ return `translate(${this.panX},${this.panY}) scale(${this.zoomK})`; },
    svgStyle(){
      const cursor = this.panDragging ? 'grabbing' : (this.spaceDown ? 'grab' : 'default');
      return `position:absolute;inset:0;background:#fff;user-select:none;cursor:${cursor};`;
    },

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
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);    
    this.pushHistory(); 
  },
  beforeUnmount(){
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp); 
  },

  methods: {
    // ---------- 유틸 ----------
    onLinkMouseDown(ln, evt){
      this.selectedId = ln.id;
    },

    layerOf(id){ return this.layers.find(l=>l.id===id) || {}; },
    layerCounts(ly){
      const ns = this.nodes.filter(n=>n.layerId===ly.id).length;
      const ps = this.paths.filter(p=>p.layerId===ly.id).length;
      return { total: ns + ps };
    },
    diamondPoints(w,h){ return `0,${h/2} ${w/2},0 ${w},${h/2} ${w/2},${h}`; },
    labelBaseY(nd){ return (nd.type==='rect'? nd.h/2 : nd.type==='tri'? nd.h*0.7 : nd.h/2); },
    labelY(nd){ return this.labelBaseY(nd) + 4; },

    toWorld(evt){
      const r = this.$refs.svg.getBoundingClientRect();
      const sx = evt.clientX - r.left, sy = evt.clientY - r.top;
      return { x: (sx - this.panX) / this.zoomK, y: (sy - this.panY) / this.zoomK };
    },
    pushHistory(){
      const snap = JSON.stringify({ nodes:this.nodes, paths:this.paths, links:this.links, seq:this.seq });
      this.history.push(snap);
      // 새로운 분기 시작 → redo 스택 비움
      this.future = [];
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
      const prev = this.history.pop();
      this.future.push(current);
      this.restoreFrom(prev);
    },
    redoHistory(){
      if (!this.future.length) return;
      const current = JSON.stringify({ nodes:this.nodes, paths:this.paths, links:this.links, seq:this.seq });
      const next = this.future.pop();
      this.history.push(current);
      this.restoreFrom(next);
    },
    // ---------- 상단 [객체 추가] ----------
    addForSelectedLayer(){
      const ly = this.layerOf(this.selectedLayerId);
      if (!ly) return;

      if (ly.kind === 'node') {
        this.pushHistory();
        // 모양/크기는 레이어에 따라 자동 결정
        const size = {
          rect:[88,44], tri:[96,52], circle:[36,36], diamond:[44,44], star:[32,32], text:[120,24]
        }[ly.shape || 'rect'] || [88,44];
        const [w,h] = size;
        const id='n'+(this.seq++);
        const x=120+Math.random()*200, y=100+Math.random()*160;

        const nodeType = (ly.shape || 'rect');
        const nd = { id, type:nodeType, x, y, w, h, label:'', layerId: ly.id, labelDx:0, labelDy:0 };
        if (ly.hollow) nd.hollow = true;
        this.nodes.push(nd);
        this.selectedId = id;
        this.$nextTick(()=> this.beginEditLabel('node', id));
      } else {
        // 라인형: 선 그리기 시작/토글
        if (!this.drawPathMode) {
          this.pushHistory();
          const id='p'+(this.seq++);
          this.paths.push({ id, layerId: ly.id, points:[], label:'' });
          this.drawingPathId=id; this.drawPathMode=true; this.selectedId=id;
        } else {
          // 이미 선 그리기 중이면 종료
          this.finishDrawingPath();
        }
      }
    },

    // ---------- 노드/링크 조작 ----------
    nodeById(id){ return this.nodes.find(n=>n.id===id) || null; },
    nodeCenter(id){
      const nd = this.nodes.find(n=>n.id===id); if(!nd) return {x:0,y:0};
      return { x: nd.x + nd.w/2, y: nd.y + this.labelBaseY(nd) };
    },

    onNodeMouseDown(nd,evt){
      if (this.linkMode){
        if (!this.pendingFrom){
          this.pendingFrom=nd.id; this.selectedId=nd.id;
        } else if (this.pendingFrom!==nd.id){
          const lid = this.linkModeLayerId || 'ly_chiip';
          this.pushHistory(); // ← 추가
          const lidNew = 'l'+(this.seq++);
          this.links.push({ id: lidNew, from:this.pendingFrom, to:nd.id, layerId: lid });
          this.selectedId = lidNew;
          this.pendingFrom=null; this.linkMode=false;
          return;
        }
        return;
      }
      const w = this.toWorld(evt);
      this.dragging={ type:'node', id:nd.id, dx:w.x - nd.x, dy:w.y - nd.y };
      this.selectedId=nd.id;
      if (evt.detail===2) this.beginEditLabel('node', nd.id);
    },

    // 방향벡터(ux,uy)로 나갈 때 노드 중심에서 외곽까지 거리
    boundaryDistance(nd, ux, uy){
      const rx = nd.w/2, ry = nd.h/2;

      if (nd.type === 'circle' || nd.hollow) {
        return Math.min(rx, ry); // 원/속빈원
      }
      if (nd.type === 'rect') {
        // 중심에서 직사각형 경계까지
        const sx = ux === 0 ? Infinity : rx / Math.abs(ux);
        const sy = uy === 0 ? Infinity : ry / Math.abs(uy);
        return Math.min(sx, sy);
      }
      if (nd.type === 'diamond') {
        // 마름모(|x|/a + |y|/b = 1)
        const a = rx, b = ry;
        return 1 / (Math.abs(ux)/a + Math.abs(uy)/b);
      }
      if (nd.type === 'tri') {
        // 삼각형은 간단히 보정된 원으로 근사
        return Math.max(rx, ry) * 0.9;
      }
      // 그 외(텍스트/별 등)도 원형 근사
      return Math.min(rx, ry);
    },

    // 링크의 시작/끝점을 노드 외곽으로 보정
    linkEndpoints(ln){
      const from = this.nodeById(ln.from);
      const to   = this.nodeById(ln.to);
      if (!from || !to) return {x1:0,y1:0,x2:0,y2:0};

      const c1 = { x: from.x + from.w/2, y: from.y + this.labelBaseY(from) };
      const c2 = { x: to.x   + to.w/2,   y: to.y   + this.labelBaseY(to)   };

      const dx = c2.x - c1.x, dy = c2.y - c1.y;
      const L  = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;

      // 선이 노드 테두리를 침범하지 않도록 앞/뒤를 각각 잘라냄
      const dFrom = this.boundaryDistance(from,  ux,  uy);
      const dTo   = this.boundaryDistance(to,   -ux, -uy);

      // 화살촉 여유(선 두께+여백)
      const pad = (this.layerOf(from.layerId).strokeWidth || 2) + 4;

      // 뒤집힘 방지(아주 가까운 노드일 때)
      const maxTrim = Math.max(0, (L - 2) / 2);

      const trimStart = Math.min(dFrom, maxTrim);
      const trimEnd   = Math.min(dTo + pad, maxTrim);

      return {
        x1: c1.x + ux * trimStart,
        y1: c1.y + uy * trimStart,
        x2: c2.x - ux * trimEnd,
        y2: c2.y - uy * trimEnd,
      };
    },


    // ---------- 폴리라인 ----------
    polyPoints(p){ return p.points.map(pt=>`${pt.x},${pt.y}`).join(' '); },
    onPathMouseDown(p, evt){
      const w = this.toWorld(evt);
      this.dragging = { type:'path', id:p.id, dx:w.x, dy:w.y };
      this.selectedId = p.id;
      if (evt.detail === 2 && this.layerOf(p.layerId).showLabel) {
        this.beginEditLabel('path', p.id);
      }
    },
    finishDrawingPath(){ this.drawPathMode=false; this.drawingPathId=null; this.pushHistory(); },

    // ---------- 마우스/줌 ----------
    onSvgMouseDown(evt){
      // ① 중클릭/우클릭 → 항상 팬
      if (evt.button===1 || evt.button===2){
        this.panDragging = true;
        const r = this.$refs.svg.getBoundingClientRect();
        this.panStart = { sx: evt.clientX - r.left, sy: evt.clientY - r.top, px: this.panX, py: this.panY };
        return;
      }

      // ② 스페이스 누른 채 왼클릭 → 어디서든 팬
      if (evt.button===0 && this.spaceDown){
        this.panDragging = true;
        const r = this.$refs.svg.getBoundingClientRect();
        this.panStart = { sx: evt.clientX - r.left, sy: evt.clientY - r.top, px: this.panX, py: this.panY };
        return;
      }

      // ③ 빈 배경을 왼클릭(도형/선 위가 아님) → 팬
      if (evt.button===0 && evt.target===this.$refs.svg && !this.drawPathMode){
        this.selectedId=null;
        this.panDragging = true;
        const r = this.$refs.svg.getBoundingClientRect();
        this.panStart = { sx: evt.clientX - r.left, sy: evt.clientY - r.top, px: this.panX, py: this.panY };
        return;
      }

      // (이하 기존 로직)
      if (evt.target===this.$refs.svg && !this.drawPathMode) this.selectedId=null;

      if (this.drawPathMode && this.drawingPathId){
        const w = this.toWorld(evt);
        const p=this.paths.find(pp=>pp.id===this.drawingPathId); p?.points.push({x:w.x,y:w.y});
      }
    },
    onSvgMouseMove(evt){
      if (this.panDragging){
        const r = this.$refs.svg.getBoundingClientRect();
        const sx = evt.clientX - r.left, sy = evt.clientY - r.top;
        this.panX = this.panStart.px + (sx - this.panStart.sx);
        this.panY = this.panStart.py + (sy - this.panStart.sy);
        return;
      }

      // 라벨 드래그를 먼저 처리 (이전엔 return 때문에 도달 못 했음)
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

      // 객체 드래그 (노드/폴리라인)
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
      const movedObj = this.dragging.moved;
      const movedLabel = this.draggingLabel.moved;
      this.dragging={ type:null, id:null, dx:0, dy:0, moved:false };
      this.panDragging=false;

      if (movedObj || movedLabel) this.pushHistory(); 

      this.draggingLabel = { kind:null, id:null, sx:0, sy:0, startDx:0, startDy:0, startPos:null, moved:false };
    },
    onSvgDblClick(){ if (this.drawPathMode) this.finishDrawingPath(); },
    onSvgWheel(evt){
      const factor = (evt.deltaY>0)? (1/1.1) : 1.1;
      this.zoomAtPointer(factor, evt);
    },
    zoomBy(factor){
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

    // ---------- 라벨 편집 ----------
    pathLabelPos(p){
      if (p.labelPos && Number.isFinite(p.labelPos.x) && Number.isFinite(p.labelPos.y)) {
        return p.labelPos;
      }
      const pts = p.points || [];
      if (!pts.length) return {x:0, y:0};
      let x=0,y=0; for (const pt of pts){ x+=pt.x; y+=pt.y; }
      const n = pts.length;
      return { x: x/n, y: y/n - 6 };
    },

    onLabelMouseDown(kind, obj, evt){
      const w = this.toWorld(evt);
      // 객체 드래그 강제 초기화(라벨만 움직이게)
      this.dragging = { type:null, id:null, dx:0, dy:0, moved:false };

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
        this.selectedId = p.id;     // 🔧 기존 nd.id 버그 수정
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

    beginEditLabel(kind, id){
      if (kind === 'node'){
        const nd=this.nodes.find(n=>n.id===id); if(!nd) return;
        this.editLabel={ visible:true, kind:'node', id, text:nd.label||'' };
      } else {
        const p=this.paths.find(pp=>pp.id===id); if(!p) return;
        if (!this.layerOf(p.layerId).showLabel) return;         //  비하천이면 편집 열지 않음
        this.editLabel={ visible:true, kind:'path', id,
          text:(p.label || this.layerOf(p.layerId).name || '') };
      }
      this.$nextTick(()=> this.$refs.labelInput?.focus());
    },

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

    // ---------- 링크/삭제 ----------
    toggleLinkMode(){
      this.linkMode = !this.linkMode;
      this.pendingFrom = null;

      const ly = this.layerOf(this.selectedLayerId);
      this.linkModeLayerId = (ly && ly.kind==='line') ? ly.id : null;
    },
    deleteSelected(){
      // 선택된 객체가 없으면 → 현재 선택 레이어의 모든 객체 삭제
      if (!this.selectedId){
        const lyId = this.selectedLayerId; if (!lyId) return;
        this.pushHistory(); 
        const removedNodeIds = new Set(this.nodes.filter(n=>n.layerId===lyId).map(n=>n.id));
        this.nodes = this.nodes.filter(n => n.layerId !== lyId);
        this.paths = this.paths.filter(p => p.layerId !== lyId);
        // 해당 노드들과 연결된 링크도 삭제
        this.links = this.links.filter(l => !removedNodeIds.has(l.from) && !removedNodeIds.has(l.to));
        return;
      }

      // 개별 선택 삭제
      const id = this.selectedId;
      this.pushHistory(); 

      this.nodes = this.nodes.filter(n => n.id !== id);
      this.paths = this.paths.filter(p => p.id !== id);
      this.links = this.links.filter(l => l.id !== id && l.from !== id && l.to !== id);

      this.selectedId = null;
      this.pendingFrom = null;
      this.linkMode = false;
    },
    // ---------- 단축키 ----------
    onKeyDown(e){
      if (e.code === 'Space'){ this.spaceDown = true; e.preventDefault(); }

      // === Backspace 정책 ===
      // - 라벨 인풋 편집 중이면 그대로 텍스트 삭제 허용 (return)
      // - 그 외에는 폴리라인/선에 대해 Backspace는 아무 동작도 하지 않게 함
      if (e.key === 'Backspace'){
        if (this.editLabel.visible) return; // 인풋 안에서는 기본동작 허용
        e.preventDefault();                 // 그 외에는 막아버림(선/경로에 영향 X)
        return;
      }

      // === 전역 Undo/Redo (OS 무관) ===
      const isUndo = (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase()==='z';
      const isRedo = (e.ctrlKey || e.metaKey) && ((e.shiftKey && e.key.toLowerCase()==='z') || e.key.toLowerCase()==='y');

      if (isUndo){
        e.preventDefault();
        // 그리기 도중에도 Backspace 대신 Ctrl/Cmd+Z로만 점 되돌리기
        if (this.drawPathMode) this.undoDrawingPathStep();
        else this.undoHistory();
        return;
      }
      if (isRedo){
        e.preventDefault();
        this.redoHistory();
        return;
      }

      // === 그 외 단축키 ===
      if (this.drawPathMode){
        // 이전에는 Backspace로 점 되돌렸지만, 이제는 사용하지 않음 (Ctrl/Cmd+Z만)
        if (e.key === 'Escape'){ e.preventDefault(); this.cancelDrawingPath(); return; }
      }

      if (this.editLabel.visible) return;

      if (e.key === 'F2' && this.selectedId){
        const nd = this.nodeById(this.selectedId);
        if (nd) this.beginEditLabel('node', this.selectedId);
        else {
          const p = this.paths.find(pp=>pp.id===this.selectedId);
          if (p && (this.layerOf(p.layerId).showLabel || p.layerId==='ly_river'))
            this.beginEditLabel('path', this.selectedId);
        }
      }

      if (e.key === 'Delete'){
        e.preventDefault();
        this.deleteSelected();
      }
    },

    onKeyUp(e){                         
      if (e.code === 'Space') this.spaceDown = false;
    },

    undoDrawingPathStep(){
      if (!this.drawPathMode || !this.drawingPathId) return;
      const p = this.paths.find(pp=>pp.id===this.drawingPathId);
      if (!p) return;
      p.points.pop();
      // 점이 0개면 유지해도 되지만, 원하면 자동 취소
      // if (p.points.length === 0) this.cancelDrawingPath();
    },

    cancelDrawingPath(){
      if (!this.drawPathMode || !this.drawingPathId) return;
      // 비어 있으면 완전히 제거
      const idx = this.paths.findIndex(pp=>pp.id===this.drawingPathId);
      if (idx >= 0 && this.paths[idx].points.length === 0){
        this.paths.splice(idx,1);
      }
      this.drawPathMode=false; this.drawingPathId=null;
    },

    // ---------- PNG 저장 ----------
    exportPNG(){
      const svgEl=this.$refs.svg, rect=svgEl.getBoundingClientRect();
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
  },
};
