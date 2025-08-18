// static/js/pages/network/network.js
// ======================================================
// 모식도 편집기 (확장판)
// - 도형: rect, tri, circle, text
// - 선형: path(폴리라인) + dash/width/arrow
// - 레이어 스타일: fill, stroke, strokeWidth, dashed, arrow
// - 폴리라인 그리기: 클릭으로 점 추가, 더블클릭 완료
// ======================================================

window.NetworkPage = {
  template: `
    <div style="display:flex;flex-direction:column;height:100vh;">
      <!-- 상단 툴바 -->
      <div style="padding:10px;border-bottom:1px solid #ccc;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <!-- 도형 추가 -->
        <button class="btn btn-sm btn-secondary" @click="addNode('rect')"   :disabled="!selectedLayerId">+ 네모</button>
        <button class="btn btn-sm btn-secondary" @click="addNode('tri')"    :disabled="!selectedLayerId">+ 세모</button>
        <button class="btn btn-sm btn-secondary" @click="addNode('circle')" :disabled="!selectedLayerId">+ 원</button>
        <button class="btn btn-sm btn-secondary" @click="addNode('text')"   :disabled="!selectedLayerId">+ 텍스트</button>

        <!-- 연결선(노드-노드) -->
        <button class="btn btn-sm btn-outline-dark" :class="{active:linkMode}" @click="toggleLinkMode">
          {{ linkMode ? '연결 취소' : '연결 모드(노드↔노드)' }}
        </button>

        <!-- 폴리라인(하천 등) -->
        <button class="btn btn-sm btn-outline-primary" :class="{active:drawPathMode}" @click="toggleDrawPathMode" :disabled="!selectedLayerId">
          {{ drawPathMode ? '선 그리기 끝내기(더블클릭)' : '선(폴리라인) 그리기' }}
        </button>

        <button class="btn btn-sm btn-outline-danger" :disabled="!selectedId" @click="deleteSelected">선택 삭제</button>
        <button class="btn btn-sm btn-success" @click="exportPNG">PNG로 저장</button>

        <div style="margin-left:auto;display:flex;gap:12px;align-items:center;color:#666;">
          <span>힌트: 노드 더블클릭 → 라벨 편집, 폴리라인은 더블클릭으로 종료</span>
        </div>
      </div>

      <div style="flex:1;display:flex;height:100%;">
        <!-- 왼쪽: 레이어 패널 -->
        <div style="width:300px;border-right:1px solid #ddd;padding:10px;overflow:auto;">
          <div style="display:flex;gap:6px;margin-bottom:8px;">
            <button class="btn btn-sm btn-primary" @click="addLayer">+ 레이어</button>
            <button class="btn btn-sm btn-outline-danger" :disabled="!selectedLayerId" @click="removeLayer(selectedLayerId)">레이어 삭제</button>
          </div>

          <div v-for="ly in layers" :key="ly.id"
               :style="'border:1px solid '+(isLayerSelected(ly.id)?'#1976d2':'#e0e0e0')+';border-radius:8px;padding:10px;margin-bottom:12px;background:#fafafa;'">
            <div style="display:flex;align-items:center;gap:8px;">
              <input type="checkbox" v-model="ly.visible" @change="onLayerVisibleChange" />
              <div @click="selectLayer(ly.id)" style="flex:1;cursor:pointer;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <!-- 미니 아이콘 -->
                  <svg width="22" height="22">
                    <rect v-if="layerCounts(ly).rect>0" x="3" y="5" width="16" height="10" rx="3" ry="3"
                          :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></rect>
                    <circle v-else-if="layerCounts(ly).circle>0" cx="11" cy="11" r="8"
                            :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></circle>
                    <polyline v-else-if="layerCounts(ly).path>0" points="2,18 9,6 18,14"
                              fill="none" :stroke="ly.stroke" stroke-width="2" :stroke-dasharray="ly.dashed?'6,4':null"></polyline>
                    <polygon v-else points="11,2 20,18 2,18" :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></polygon>
                  </svg>

                  <!-- 레이어 이름(더블클릭 수정) -->
                  <span v-if="!ly._editing" @dblclick.stop="beginEditLayerName(ly)" :style="isLayerSelected(ly.id)?'font-weight:600;color:#1976d2;':''">
                    {{ ly.name }}
                  </span>
                  <input v-else v-model="ly._nameDraft" @keydown.enter.prevent="applyEditLayerName(ly)" @blur="applyEditLayerName(ly)"
                         style="width:140px;height:24px;font-size:12px;padding:2px 6px;border:1px solid #1976d2;border-radius:6px;" />

                  <!-- 개수 뱃지 -->
                  <span style="margin-left:auto;font-size:12px;color:#555;">
                    총 {{ layerCounts(ly).total }}개
                    <span style="opacity:.7;">
                      (■{{ layerCounts(ly).rect }}, ▲{{ layerCounts(ly).tri }},
                       ●{{ layerCounts(ly).circle }}, T{{ layerCounts(ly).text }}, ─{{ layerCounts(ly).path }})
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <!-- 스타일 -->
            <div style="display:grid;grid-template-columns:60px 1fr;gap:6px;align-items:center;margin-top:8px;">
              <label style="font-size:12px;color:#666;">채우기</label>
              <input type="color" v-model="ly.fill" title="채우기색" />
              <label style="font-size:12px;color:#666;">선색</label>
              <input type="color" v-model="ly.stroke" title="선색" />
              <label style="font-size:12px;color:#666;">두께</label>
              <input type="number" v-model.number="ly.strokeWidth" min="1" max="12" style="width:80px" />
              <label style="font-size:12px;color:#666;">점선</label>
              <input type="checkbox" v-model="ly.dashed" />
              <label style="font-size:12px;color:#666;">화살표</label>
              <input type="checkbox" v-model="ly.arrow" />
            </div>

            <!-- 빠른추가 -->
            <div style="display:flex;gap:4px;justify-content:flex-end;margin-top:8px;">
              <button class="btn btn-xs" @click="addNode('rect',   ly.id)">■</button>
              <button class="btn btn-xs" @click="addNode('tri',    ly.id)">▲</button>
              <button class="btn btn-xs" @click="addNode('circle', ly.id)">●</button>
              <button class="btn btn-xs" @click="addNode('text',   ly.id)">T</button>
            </div>
          </div>
        </div>

        <!-- 오른쪽: 캔버스 -->
        <div style="flex:1;position:relative;">
          <svg ref="svg" id="diagram"
               :width="'100%'" :height="'100%'"
               style="position:absolute;inset:0;background:#fff;user-select:none;cursor:default;"
               @mousedown="onSvgMouseDown" @mousemove="onSvgMouseMove" @mouseup="onSvgMouseUp" @dblclick="onSvgDblClick">

            <!-- 화살표 마커 -->
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z"></path>
              </marker>
            </defs>

            <!-- 폴리라인(레이어별 스타일 적용) -->
            <g>
              <polyline v-for="p in visiblePaths" :key="p.id"
                        :points="polyPoints(p)"
                        fill="none"
                        :stroke="layerOf(p.layerId).stroke"
                        :stroke-width="layerOf(p.layerId).strokeWidth"
                        :stroke-dasharray="layerOf(p.layerId).dashed?'8,6':null"
                        :marker-end="layerOf(p.layerId).arrow?'url(#arrow)':null"
                        @mousedown.stop="onPathMouseDown(p, $event)"/>
            </g>

            <!-- 연결선(노드↔노드) -->
            <g>
              <line v-for="ln in visibleLinks" :key="ln.id"
                    :x1="nodeCenter(ln.from).x" :y1="nodeCenter(ln.from).y"
                    :x2="nodeCenter(ln.to).x"   :y2="nodeCenter(ln.to).y"
                    :stroke="layerOf(nodeById(ln.from)?.layerId).stroke"
                    :stroke-width="layerOf(nodeById(ln.from)?.layerId).strokeWidth"
                    :marker-end="layerOf(nodeById(ln.from)?.layerId).arrow?'url(#arrow)':null"
                    :stroke-dasharray="layerOf(nodeById(ln.from)?.layerId).dashed?'8,6':null"/>
            </g>

            <!-- 네모 -->
            <g v-for="nd in visibleRectNodes" :key="nd.id"
               :transform="'translate('+nd.x+','+nd.y+')'"
               @mousedown.stop="onNodeMouseDown(nd, $event)">
              <rect :width="nd.w" :height="nd.h" :rx="8" :ry="8"
                    :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                    :stroke-width="nd.id===selectedId?2:layerOf(nd.layerId).strokeWidth"
                    :fill="layerOf(nd.layerId).fill"/>
              <text :x="nd.w/2" :y="nd.h/2+4" text-anchor="middle" font-size="12">{{ nd.label }}</text>
            </g>

            <!-- 세모 -->
            <g v-for="nd in visibleTriNodes" :key="nd.id"
               :transform="'translate('+nd.x+','+nd.y+')'"
               @mousedown.stop="onNodeMouseDown(nd, $event)">
              <polygon :points="'0,'+nd.h+' '+nd.w/2+',0 '+nd.w+','+nd.h"
                       :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                       :stroke-width="nd.id===selectedId?2:layerOf(nd.layerId).strokeWidth"
                       :fill="layerOf(nd.layerId).fill"/>
              <text :x="nd.w/2" :y="nd.h*0.7" text-anchor="middle" font-size="12">{{ nd.label }}</text>
            </g>

            <!-- 원 -->
            <g v-for="nd in visibleCircleNodes" :key="nd.id"
               :transform="'translate('+nd.x+','+nd.y+')'"
               @mousedown.stop="onNodeMouseDown(nd, $event)">
              <circle :cx="nd.w/2" :cy="nd.h/2" :r="Math.min(nd.w,nd.h)/2"
                      :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                      :stroke-width="nd.id===selectedId?2:layerOf(nd.layerId).strokeWidth"
                      :fill="layerOf(nd.layerId).fill"/>
              <text :x="nd.w/2" :y="nd.h/2+4" text-anchor="middle" font-size="12">{{ nd.label }}</text>
            </g>

            <!-- 텍스트 -->
            <g v-for="nd in visibleTextNodes" :key="nd.id"
               :transform="'translate('+nd.x+','+nd.y+')'"
               @mousedown.stop="onNodeMouseDown(nd, $event)">
              <text :x="nd.w/2" :y="nd.h/2" text-anchor="middle"
                    :fill="layerOf(nd.layerId).stroke" font-size="13" font-weight="600">
                {{ nd.label }}
              </text>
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
    return {
      // 레이어
      layers: [
        { id: 'ly1', name: '레이어 1', visible: true, fill: '#ffebee', stroke: '#333', strokeWidth: 2, dashed: false, arrow: false, _editing:false, _nameDraft:'' },
      ],
      selectedLayerId: 'ly1',

      // 도형/선/링크
      nodes: [],   // {id,type:'rect'|'tri'|'circle'|'text',x,y,w,h,label,layerId}
      links: [],   // {id,from:nodeId,to:nodeId}
      paths: [],   // {id,layerId,points:[{x,y}], x,y (drag offset anchor)}
      seq: 1,

      // 상태
      selectedId: null,       // nodeId | pathId
      dragging: { type:null, id:null, dx:0, dy:0 },
      linkMode: false,
      pendingFrom: null,

      drawPathMode: false,    // 폴리라인 그리기 중 여부
      drawingPathId: null,

      // 라벨 편집
      editLabel: { visible:false, id:null, text:'' },
    };
  },

  computed: {
    // 가시 노드/경로
    visibleNodes() {
      const visibleLayerIds = new Set(this.layers.filter(l=>l.visible).map(l=>l.id));
      return this.nodes.filter(n => visibleLayerIds.has(n.layerId));
    },
    visibleRectNodes()   { return this.visibleNodes.filter(n => n.type === 'rect'); },
    visibleTriNodes()    { return this.visibleNodes.filter(n => n.type === 'tri'); },
    visibleCircleNodes() { return this.visibleNodes.filter(n => n.type === 'circle'); },
    visibleTextNodes()   { return this.visibleNodes.filter(n => n.type === 'text'); },

    visiblePaths() {
      const vis = new Set(this.layers.filter(l=>l.visible).map(l=>l.id));
      return this.paths.filter(p => vis.has(p.layerId));
    },

    // 링크(보이는 노드만)
    visibleLinks() {
      const vis = new Set(this.visibleNodes.map(n=>n.id));
      return this.links.filter(ln => vis.has(ln.from) && vis.has(ln.to));
    },

    // 라벨 편집 인풋 위치
    editLabelStyle() {
      if (!this.editLabel.visible) return {};
      const nd = this.nodes.find(n => n.id === this.editLabel.id);
      if (!nd) return {};
      const left = nd.x + nd.w/2 - 60;
      const baseY = (nd.type==='rect'? nd.h/2 : nd.type==='tri'? nd.h*0.7 : nd.h/2);
      const top  = nd.y + baseY - 12;
      return `position:absolute;left:${left}px;top:${top}px;width:120px;height:24px;border:1px solid #1976d2;border-radius:6px;padding:2px 6px;`;
    }
  },

  methods: {
    // ---------- 레이어 ----------
    addLayer() {
      const id = 'ly' + (this.seq++);
      const layer = { id, name:`레이어 ${this.layers.length+1}`, visible:true, fill:'#e3f2fd', stroke:'#1565c0', strokeWidth:2, dashed:false, arrow:false, _editing:false, _nameDraft:'' };
      this.layers.push(layer);
      this.selectedLayerId = id;
    },
    removeLayer(layerId) {
      if (!layerId) return;
      const nodeIdsToRemove = new Set(this.nodes.filter(n=>n.layerId===layerId).map(n=>n.id));
      this.nodes = this.nodes.filter(n=>n.layerId!==layerId);
      this.links = this.links.filter(l => !nodeIdsToRemove.has(l.from) && !nodeIdsToRemove.has(l.to));
      this.paths = this.paths.filter(p => p.layerId!==layerId);
      this.layers = this.layers.filter(l=>l.id!==layerId);
      if (this.selectedLayerId === layerId) this.selectedLayerId = this.layers[0]?.id || null;
      if (this.selectedId && (nodeIdsToRemove.has(this.selectedId) || this.paths.find(p=>p.id===this.selectedId)?.layerId===layerId)) this.selectedId = null;
    },
    selectLayer(id) { this.selectedLayerId = id; },
    isLayerSelected(id) { return this.selectedLayerId === id; },
    layerOf(id) { return this.layers.find(l=>l.id===id) || { fill:'#fff', stroke:'#333', strokeWidth:2, dashed:false, arrow:false }; },
    onLayerVisibleChange() {
      const visIds = new Set([...this.visibleNodes.map(n=>n.id), ...this.visiblePaths.map(p=>p.id)]);
      if (this.selectedId && !visIds.has(this.selectedId)) this.selectedId = null;
    },
    beginEditLayerName(ly) { ly._editing = true; ly._nameDraft = ly.name; },
    applyEditLayerName(ly) { ly.name = (ly._nameDraft || '').trim() || ly.name; ly._editing = false; },
    layerCounts(ly) {
      const ns = this.nodes.filter(n=>n.layerId===ly.id);
      const ps = this.paths.filter(p=>p.layerId===ly.id).length;
      return {
        total: ns.length + ps,
        rect:  ns.filter(n=>n.type==='rect').length,
        tri:   ns.filter(n=>n.type==='tri').length,
        circle:ns.filter(n=>n.type==='circle').length,
        text:  ns.filter(n=>n.type==='text').length,
        path:  ps
      };
    },

    // ---------- 노드 ----------
    addNode(kind, explicitLayerId=null) {
      const layerId = explicitLayerId || this.selectedLayerId;
      if (!layerId) { alert('먼저 레이어를 선택하세요.'); return; }

      const id = 'n' + (this.seq++);
      const x = 120 + Math.random()*200;
      const y = 100 + Math.random()*160;
      const w = (kind==='text'? 120 : 110), h = (kind==='text'? 24 : 60);
      const labelMap = { rect:'네모', tri:'세모', circle:'원', text:'텍스트' };
      this.nodes.push({ id, type: kind, x, y, w, h, label: labelMap[kind] || '', layerId });
      this.selectedId = id;
      if (kind==='text') this.$nextTick(() => this.beginEditLabel(id));
    },
    nodeCenter(id) {
      const nd = this.nodes.find(n=>n.id===id);
      if (!nd) return {x:0,y:0};
      const yc = (nd.type==='rect'? nd.h/2 : nd.type==='tri'? nd.h*0.7 : nd.h/2);
      return { x: nd.x + nd.w/2, y: nd.y + yc };
    },
    nodeById(id){ return this.nodes.find(n=>n.id===id) || null; },

    // ---------- 폴리라인 ----------
    toggleDrawPathMode() {
      if (this.drawPathMode) { this.finishDrawingPath(); }
      else { this.drawPathMode = true; this.startNewPath(); }
    },
    startNewPath() {
      if (!this.selectedLayerId) { alert('레이어를 먼저 선택하세요.'); this.drawPathMode=false; return; }
      const id = 'p' + (this.seq++);
      const p = { id, layerId: this.selectedLayerId, points: [], x:0, y:0 };
      this.paths.push(p);
      this.drawingPathId = id;
      this.selectedId = id;
    },
    finishDrawingPath() {
      this.drawPathMode = false;
      this.drawingPathId = null;
    },
    polyPoints(p) { return p.points.map(pt => `${pt.x},${pt.y}`).join(' '); },

    // ---------- 마우스 인터랙션 ----------
    onNodeMouseDown(nd, evt) {
      if (nd.layerId) this.selectedLayerId = nd.layerId;

      if (this.linkMode) {
        if (!this.pendingFrom) { this.pendingFrom = nd.id; this.selectedId = nd.id; }
        else if (this.pendingFrom && this.pendingFrom !== nd.id) {
          this.links.push({ id: 'l'+(this.seq++), from: this.pendingFrom, to: nd.id });
          this.pendingFrom = null; this.linkMode = false;
        }
        return;
      }
      const svgRect = this.$refs.svg.getBoundingClientRect();
      const mouseX = evt.clientX - svgRect.left;
      const mouseY = evt.clientY - svgRect.top;
      this.dragging.type = 'node';
      this.dragging.id = nd.id;
      this.dragging.dx = mouseX - nd.x;
      this.dragging.dy = mouseY - nd.y;
      this.selectedId = nd.id;

      if (evt.detail === 2 && nd.type!=='text') this.beginEditLabel(nd.id); // 더블클릭: 라벨 편집
    },
    onPathMouseDown(p, evt) {
      if (p.layerId) this.selectedLayerId = p.layerId;
      const svgRect = this.$refs.svg.getBoundingClientRect();
      const mouseX = evt.clientX - svgRect.left;
      const mouseY = evt.clientY - svgRect.top;
      this.dragging.type = 'path';
      this.dragging.id = p.id;
      this.dragging.dx = mouseX;
      this.dragging.dy = mouseY;
      this.selectedId = p.id;
    },
    onSvgMouseDown(evt) {
      if (evt.target === this.$refs.svg && !this.drawPathMode) this.selectedId = null;
      // 폴리라인 그리기 중: 점 추가
      if (this.drawPathMode && this.drawingPathId) {
        const svgRect = this.$refs.svg.getBoundingClientRect();
        const x = evt.clientX - svgRect.left;
        const y = evt.clientY - svgRect.top;
        const p = this.paths.find(pp=>pp.id===this.drawingPathId);
        p?.points.push({x,y});
      }
    },
    onSvgMouseMove(evt) {
      if (!this.dragging.id) return;
      const svgRect = this.$refs.svg.getBoundingClientRect();
      if (this.dragging.type === 'node') {
        const nx = evt.clientX - svgRect.left - this.dragging.dx;
        const ny = evt.clientY - svgRect.top  - this.dragging.dy;
        const nd = this.nodes.find(n=>n.id===this.dragging.id);
        if (nd) { nd.x = nx; nd.y = ny; }
      } else if (this.dragging.type === 'path') {
        const p = this.paths.find(pp=>pp.id===this.dragging.id);
        if (p) {
          const ox = evt.clientX - svgRect.left - this.dragging.dx;
          const oy = evt.clientY - svgRect.top  - this.dragging.dy;
          p.points.forEach(pt => { pt.x += ox; pt.y += oy; });
          this.dragging.dx = evt.clientX - svgRect.left;
          this.dragging.dy = evt.clientY - svgRect.top;
        }
      }
    },
    onSvgMouseUp() { this.dragging.type = null; this.dragging.id = null; },
    onSvgDblClick() {
      if (this.drawPathMode) this.finishDrawingPath();
    },

    // ---------- 링크 ----------
    toggleLinkMode() { this.linkMode = !this.linkMode; this.pendingFrom = null; },

    // ---------- 삭제 ----------
    deleteSelected() {
      const id = this.selectedId;
      if (!id) return;
      // 노드?
      const beforeNodes = this.nodes.length;
      this.nodes = this.nodes.filter(n => n.id !== id);
      if (this.nodes.length !== beforeNodes) {
        this.links = this.links.filter(l => l.from !== id && l.to !== id);
      } else {
        // 경로?
        this.paths = this.paths.filter(p => p.id !== id);
      }
      this.selectedId = null;
    },

    // ---------- 라벨 편집 ----------
    beginEditLabel(id) {
      const nd = this.nodes.find(n => n.id===id);
      if (!nd) return;
      this.editLabel.id = id;
      this.editLabel.text = nd.label || '';
      this.editLabel.visible = true;
      this.$nextTick(()=> this.$refs.labelInput?.focus());
    },
    applyLabel() {
      const id = this.editLabel.id;
      const nd = this.nodes.find(n => n.id===id);
      if (nd) nd.label = this.editLabel.text;
      this.editLabel.visible = false;
      this.editLabel.id = null;
    },

    // ---------- PNG 내보내기 ----------
    exportPNG() {
      const svgEl = this.$refs.svg;
      const rect = svgEl.getBoundingClientRect();
      const clone = svgEl.cloneNode(true);
      clone.setAttribute('width', rect.width);
      clone.setAttribute('height', rect.height);
      clone.style.background = '#ffffff';

      const svgData = new XMLSerializer().serializeToString(clone);
      const svgBlob = new Blob([svgData], {type: 'image/svg+xml;charset=utf-8'});
      const url = URL.createObjectURL(svgBlob);

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = rect.width;
        canvas.height = rect.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);

        const pngURL = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngURL;
        a.download = 'diagram.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      };
      img.src = url;
    },
  },
};
