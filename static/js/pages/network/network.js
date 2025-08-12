// ======================================================
// network.js — 모식도 전용 + "레이어 패널" 구현
//  - 좌측 레이어 목록(표시/숨김, 선택, 이름변경, 삭제, 개수표시, 아이콘)
//  - 선택 레이어에 네모/세모 추가, 드래그 이동, 라벨 편집(더블클릭)
//  - 연결 모드(화살표), 선택 삭제, PNG 내보내기
//  - Vue 3 호환 (v-for와 v-if 분리, 필터링된 computed 사용)
// ======================================================

window.NetworkPage = {
  template: `
    <div style="display:flex;flex-direction:column;height:100vh;">
      <!-- 상단 툴바 -->
      <div style="padding:10px;border-bottom:1px solid #ccc;display:flex;gap:8px;align-items:center;">
        <button class="btn btn-sm btn-secondary" @click="addNode('rect')" :disabled="!selectedLayerId">+ 네모(선택 레이어)</button>
        <button class="btn btn-sm btn-secondary" @click="addNode('tri')"  :disabled="!selectedLayerId">+ 세모(선택 레이어)</button>
        <button class="btn btn-sm btn-outline-dark" :class="{active:linkMode}" @click="toggleLinkMode">
          {{ linkMode ? '연결 취소' : '연결 모드' }}
        </button>
        <button class="btn btn-sm btn-outline-danger" :disabled="!selectedId" @click="deleteSelected">삭제</button>
        <button class="btn btn-sm btn-success" @click="exportPNG">PNG로 저장</button>

        <div style="margin-left:auto;display:flex;gap:8px;align-items:center;color:#666;">
          <span>힌트: 노드 더블클릭 → 라벨 편집, 빈 곳 클릭 → 선택 해제</span>
        </div>
      </div>

      <div style="flex:1;display:flex;height:100%;">
        <!-- 왼쪽: 레이어 패널 -->
        <div style="width:280px;border-right:1px solid #ddd;padding:10px;overflow:auto;">
          <div style="display:flex;gap:6px;margin-bottom:8px;">
            <button class="btn btn-sm btn-primary" @click="addLayer">+ 레이어</button>
            <button class="btn btn-sm btn-outline-danger" :disabled="!selectedLayerId" @click="removeLayer(selectedLayerId)">레이어 삭제</button>
          </div>

          <div v-for="ly in layers" :key="ly.id"
               :style="'border:1px solid '+(isLayerSelected(ly.id)?'#1976d2':'#e0e0e0')+';border-radius:8px;padding:8px;margin-bottom:10px;background:#fafafa;'">
            <div style="display:flex;align-items:center;gap:8px;">
              <input type="checkbox" v-model="ly.visible" @change="onLayerVisibleChange" />
              <div @click="selectLayer(ly.id)" style="flex:1;cursor:pointer;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <!-- 미니 아이콘 -->
                  <svg width="22" height="22">
                    <rect v-if="layerCounts(ly).rect>0" x="2" y="2" width="18" height="12" rx="3" ry="3" :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></rect>
                    <polygon v-else points="11,2 20,18 2,18" :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></polygon>
                  </svg>

                  <!-- 레이어 이름(더블클릭 수정) -->
                  <span v-if="!ly._editing" @dblclick.stop="beginEditLayerName(ly)" :style="isLayerSelected(ly.id)?'font-weight:600;color:#1976d2;':''">{{ ly.name }}</span>
                  <input v-else v-model="ly._nameDraft" @keydown.enter.prevent="applyEditLayerName(ly)" @blur="applyEditLayerName(ly)"
                         style="width:140px;height:24px;font-size:12px;padding:2px 6px;border:1px solid #1976d2;border-radius:6px;" />

                  <!-- 개수 뱃지 -->
                  <span style="margin-left:auto;font-size:12px;color:#555;">
                    총 {{ layerCounts(ly).total }}개
                    <span style="opacity:.7;">(■ {{ layerCounts(ly).rect }}, ▲ {{ layerCounts(ly).tri }})</span>
                  </span>
                </div>
              </div>
            </div>

            <!-- 컬러/빠른추가 -->
            <div style="display:flex;gap:6px;align-items:center;margin-top:8px;">
              <label style="font-size:12px;color:#666;">색상</label>
              <input type="color" v-model="ly.fill" title="채우기색" />
              <input type="color" v-model="ly.stroke" title="선색" />
              <div style="margin-left:auto;display:flex;gap:4px;">
                <button class="btn btn-xs" @click="addNode('rect', ly.id)">■</button>
                <button class="btn btn-xs" @click="addNode('tri',  ly.id)">▲</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 오른쪽: 캔버스 -->
        <div style="flex:1;position:relative;">
          <svg ref="svg" id="diagram"
               :width="'100%'" :height="'100%'"
               style="position:absolute;inset:0;background:#fff;user-select:none;cursor:default;"
               @mousedown="onSvgMouseDown" @mousemove="onSvgMouseMove" @mouseup="onSvgMouseUp">

            <!-- 화살표 마커 -->
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5"
                      markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z"></path>
              </marker>
            </defs>

            <!-- 연결선 (보이는 레이어 노드들 사이만 그려짐) -->
            <g>
              <line v-for="ln in visibleLinks" :key="ln.id"
                    :x1="nodeCenter(ln.from).x" :y1="nodeCenter(ln.from).y"
                    :x2="nodeCenter(ln.to).x"   :y2="nodeCenter(ln.to).y"
                    stroke="#2e7d32" stroke-width="2" marker-end="url(#arrow)"/>
            </g>

            <!-- 네모 노드 -->
            <g v-for="nd in visibleRectNodes" :key="nd.id"
               :transform="'translate('+nd.x+','+nd.y+')'"
               @mousedown.stop="onNodeMouseDown(nd, $event)">
              <rect :width="nd.w" :height="nd.h" :rx="8" :ry="8"
                    :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                    :stroke-width="nd.id===selectedId?2:1"
                    :fill="layerOf(nd.layerId).fill"/>
              <text :x="nd.w/2" :y="nd.h/2+4" text-anchor="middle" font-size="12">{{ nd.label }}</text>
            </g>

            <!-- 세모 노드 -->
            <g v-for="nd in visibleTriNodes" :key="nd.id"
               :transform="'translate('+nd.x+','+nd.y+')'"
               @mousedown.stop="onNodeMouseDown(nd, $event)">
              <polygon :points="'0,'+nd.h+' '+nd.w/2+',0 '+nd.w+','+nd.h"
                       :stroke="nd.id===selectedId?'#1976d2':layerOf(nd.layerId).stroke"
                       :stroke-width="nd.id===selectedId?2:1"
                       :fill="layerOf(nd.layerId).fill"/>
              <text :x="nd.w/2" :y="nd.h*0.7" text-anchor="middle" font-size="12">{{ nd.label }}</text>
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
        { id: 'ly1', name: '레이어 1', visible: true,  fill: '#ffebee', stroke: '#333', _editing:false, _nameDraft:'' },
      ],
      selectedLayerId: 'ly1',

      // 노드/링크
      nodes: [], // {id,type:'rect'|'tri',x,y,w,h,label,layerId}
      links: [], // {id,from:<nodeId>,to:<nodeId>}
      seq: 1,

      // 선택/드래그/연결
      selectedId: null,
      dragging: { id:null, dx:0, dy:0 },
      linkMode: false,
      pendingFrom: null,

      // 라벨 편집
      editLabel: { visible:false, id:null, text:'' },
    };
  },

  computed: {
    // 레이어별 가시성 적용된 노드들
    visibleNodes() {
      const visibleLayerIds = new Set(this.layers.filter(l=>l.visible).map(l=>l.id));
      return this.nodes.filter(n => visibleLayerIds.has(n.layerId));
    },
    visibleRectNodes() { return this.visibleNodes.filter(n => n && n.type === 'rect'); },
    visibleTriNodes()  { return this.visibleNodes.filter(n => n && n.type === 'tri'); },

    // 보이는 노드만 대상으로 한 링크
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
      const top  = nd.y + (nd.type==='rect' ? nd.h/2-10 : nd.h*0.7-12);
      return `position:absolute;left:${left}px;top:${top}px;width:120px;height:24px;border:1px solid #1976d2;border-radius:6px;padding:2px 6px;`;
    }
  },

  methods: {
    // ---------- 레이어 ----------
    addLayer() {
      const id = 'ly' + (this.seq++);
      const layer = { id, name:`레이어 ${this.layers.length+1}`, visible:true, fill:'#e3f2fd', stroke:'#333', _editing:false, _nameDraft:'' };
      this.layers.push(layer);
      this.selectedLayerId = id;
    },
    removeLayer(layerId) {
      if (!layerId) return;
      // 레이어 지우면 해당 레이어의 노드와 연결도 제거
      const nodeIdsToRemove = new Set(this.nodes.filter(n=>n.layerId===layerId).map(n=>n.id));
      this.nodes = this.nodes.filter(n=>n.layerId!==layerId);
      this.links = this.links.filter(l => !nodeIdsToRemove.has(l.from) && !nodeIdsToRemove.has(l.to));
      this.layers = this.layers.filter(l=>l.id!==layerId);
      if (this.selectedLayerId === layerId) this.selectedLayerId = this.layers[0]?.id || null;
      if (this.selectedId && nodeIdsToRemove.has(this.selectedId)) this.selectedId = null;
    },
    selectLayer(id) { this.selectedLayerId = id; },
    isLayerSelected(id) { return this.selectedLayerId === id; },
    layerOf(id) { return this.layers.find(l=>l.id===id) || { fill:'#fff', stroke:'#333' }; },
    onLayerVisibleChange() {
      // 보이는 상태가 변하면 선택 노드가 화면 밖이면 선택 해제
      const visIds = new Set(this.visibleNodes.map(n=>n.id));
      if (this.selectedId && !visIds.has(this.selectedId)) this.selectedId = null;
    },
    beginEditLayerName(ly) {
      ly._editing = true;
      ly._nameDraft = ly.name;
    },
    applyEditLayerName(ly) {
      ly.name = (ly._nameDraft || '').trim() || ly.name;
      ly._editing = false;
    },
    layerCounts(ly) {
      const ns = this.nodes.filter(n=>n.layerId===ly.id);
      return {
        total: ns.length,
        rect:  ns.filter(n=>n.type==='rect').length,
        tri:   ns.filter(n=>n.type==='tri').length
      };
    },

    // ---------- 노드 ----------
    addNode(kind, explicitLayerId=null) {
      const layerId = explicitLayerId || this.selectedLayerId;
      if (!layerId) { alert('먼저 레이어를 선택하세요.'); return; }

      const id = 'n' + (this.seq++);
      const x = 120 + Math.random()*200;
      const y = 100 + Math.random()*160;
      const w = 110, h = 60;
      this.nodes.push({ id, type: kind, x, y, w, h, label: (kind==='rect'?'네모':'세모'), layerId });
      this.selectedId = id;
      this.$nextTick(() => this.beginEditLabel(id));
    },
    nodeCenter(id) {
      const nd = this.nodes.find(n=>n.id===id);
      if (!nd) return {x:0,y:0};
      return { x: nd.x + nd.w/2, y: nd.y + (nd.type==='rect'? nd.h/2 : nd.h*0.7) };
    },

    // ---------- 선택/드래그 ----------
    onNodeMouseDown(nd, evt) {
      // 선택 레이어 동기화(이 노드의 레이어로 자동 스위치)
      if (nd.layerId) this.selectedLayerId = nd.layerId;

      if (this.linkMode) {
        if (!this.pendingFrom) {
          this.pendingFrom = nd.id;
          this.selectedId = nd.id;
        } else if (this.pendingFrom && this.pendingFrom !== nd.id) {
          this.links.push({ id: 'l'+(this.seq++), from: this.pendingFrom, to: nd.id });
          this.pendingFrom = null;
          this.linkMode = false;
        }
        return;
      }
      const svgRect = this.$refs.svg.getBoundingClientRect();
      const mouseX = evt.clientX - svgRect.left;
      const mouseY = evt.clientY - svgRect.top;
      this.dragging.id = nd.id;
      this.dragging.dx = mouseX - nd.x;
      this.dragging.dy = mouseY - nd.y;
      this.selectedId = nd.id;

      if (evt.detail === 2) this.beginEditLabel(nd.id); // 더블클릭: 라벨 편집
    },
    onSvgMouseDown(evt) {
      if (evt.target === this.$refs.svg) this.selectedId = null; // 빈 곳 클릭 → 선택 해제
    },
    onSvgMouseMove(evt) {
      if (!this.dragging.id) return;
      const svgRect = this.$refs.svg.getBoundingClientRect();
      const nx = evt.clientX - svgRect.left - this.dragging.dx;
      const ny = evt.clientY - svgRect.top  - this.dragging.dy;
      const nd = this.nodes.find(n=>n.id===this.dragging.id);
      if (nd) { nd.x = nx; nd.y = ny; }
    },
    onSvgMouseUp() {
      this.dragging.id = null;
    },

    // ---------- 연결 ----------
    toggleLinkMode() {
      this.linkMode = !this.linkMode;
      this.pendingFrom = null;
    },

    // ---------- 삭제 ----------
    deleteSelected() {
      const id = this.selectedId;
      if (!id) return;
      this.nodes = this.nodes.filter(n => n.id !== id);
      this.links = this.links.filter(l => l.from !== id && l.to !== id);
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
