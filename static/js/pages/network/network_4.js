// static/js/pages/network/network.js
// 좌측 레이어: 체크박스 + 모형아이콘 + 이름 + 개수 (편집/선택 없음)
// 도형 기본크기 축소, 캔버스 확대/축소(휠) + 이동(중클/우클 드래그) 지원

window.NetworkPage = {
  template: `
    <div style="display:flex;flex-direction:column;height:100vh;">
      <!-- 툴바 -->
      <div style="padding:10px;border-bottom:1px solid #ccc;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <!-- 그리기 대상 레이어 선택 -->
        <div style="display:flex;gap:6px;align-items:center;">
          <label style="font-size:12px;color:#666;">노드 레이어</label>
          <select v-model="drawNodeLayerId" style="height:28px;">
            <option v-for="ly in nodeLayers" :key="ly.id" :value="ly.id">{{ ly.name }}</option>
          </select>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <label style="font-size:12px;color:#666;">선 레이어</label>
          <select v-model="drawLineLayerId" style="height:28px;">
            <option v-for="ly in lineLayers" :key="ly.id" :value="ly.id">{{ ly.name }}</option>
          </select>
        </div>

        <!-- 도형 추가 -->
        <button class="btn btn-sm btn-secondary" @click="addNode('rect')">+ 네모</button>
        <button class="btn btn-sm btn-secondary" @click="addNode('tri')">+ 세모</button>
        <button class="btn btn-sm btn-secondary" @click="addNode('circle')">+ 원</button>
        <button class="btn btn-sm btn-secondary" @click="addNode('text')">+ 텍스트</button>

        <!-- 링크 / 폴리라인 -->
        <button class="btn btn-sm btn-outline-dark" :class="{active:linkMode}" @click="toggleLinkMode">
          {{ linkMode ? '연결 취소' : '연결 모드(노드↔노드)' }}
        </button>
        <button class="btn btn-sm btn-outline-primary" :class="{active:drawPathMode}" @click="toggleDrawPathMode">
          {{ drawPathMode ? '선 그리기 끝내기(더블클릭)' : '선(폴리라인) 그리기' }}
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
      </div>

      <div style="flex:1;display:flex;height:100%;">
        <!-- 좌측: 고정 레이어 패널 -->
        <div style="width:300px;border-right:1px solid #ddd;padding:10px;overflow:auto;">
          <div v-for="ly in layers" :key="ly.id"
               style="border:1px solid #e0e0e0;border-radius:8px;padding:8px 10px;margin-bottom:8px;background:#fafafa;">
            <div style="display:flex;align-items:center;gap:8px;">
              <input type="checkbox" v-model="ly.visible" />
              <!-- 아이콘 -->
              <svg width="24" height="20">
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
                  <circle v-if="ly.nodeShape==='circle'" cx="11" cy="10" r="7"
                          :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></circle>
                  <rect v-else-if="ly.nodeShape==='rect'" x="3" y="4" width="16" height="12" rx="3" ry="3"
                        :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></rect>
                  <polygon v-else points="11,2 21,18 1,18"
                           :fill="ly.fill" :stroke="ly.stroke" stroke-width="1"></polygon>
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
            <!-- 전체 컨텐츠를 transform으로 묶음 -->
            <g :transform="viewportTransform">
              <!-- 공용 화살표 -->
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z"></path>
                </marker>
              </defs>

              <!-- 폴리라인 -->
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

              <!-- 링크(노드↔노드) -->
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
                      :fill="layerOf(nd.layerId).stroke" font-size="13" font-weight="600">{{ nd.label }}</text>
              </g>
            </g>
          </svg>

          <!-- 라벨 인라인 편집 (줌/팬 보정) -->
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
    const L = [
      { id:'ly_river' , name:'하천',     kind:'line',  stroke:'#00a7e1', strokeWidth:3, dashed:false, arrow:false, visible:true },
      { id:'ly_export', name:'유출/침투', kind:'line',  stroke:'#2e7d32', strokeWidth:2, dashed:true,  arrow:false, visible:true },
      { id:'ly_env',    name:'유지유량', kind:'line',  stroke:'#9c27b0', strokeWidth:2, dashed:true,  arrow:false, visible:true },
      { id:'ly_flow',   name:'도수/이송', kind:'line',  stroke:'#e53935', strokeWidth:2, dashed:false, arrow:true , visible:true },
      { id:'ly_city',   name:'도시',       kind:'node', nodeShape:'circle', fill:'#ff5252', stroke:'#b71c1c', strokeWidth:2, visible:true },
      { id:'ly_agri',   name:'농업',       kind:'node', nodeShape:'circle', fill:'#66bb6a', stroke:'#1b5e20', strokeWidth:2, visible:true },
      { id:'ly_ind',    name:'공업',       kind:'node', nodeShape:'circle', fill:'#ef5350', stroke:'#b71c1c', strokeWidth:2, visible:true },
      { id:'ly_intake', name:'취수지점',   kind:'node', nodeShape:'rect',   fill:'#a5d6a7', stroke:'#1b5e20', strokeWidth:2, visible:true },
      { id:'ly_wwtp',   name:'하수처리장', kind:'node', nodeShape:'rect',   fill:'#8d6e63', stroke:'#4e342e', strokeWidth:2, visible:true },
      { id:'ly_split',  name:'분배지점',   kind:'node', nodeShape:'tri',    fill:'#ffd54f', stroke:'#f57f17', strokeWidth:2, visible:true },
      { id:'ly_text',   name:'라벨',       kind:'node', nodeShape:'rect',   fill:'#ffffff', stroke:'#333333', strokeWidth:1, visible:true },
    ];
    return {
      layers: L,

      // 그리기용 대상 레이어
      drawNodeLayerId: L.find(x=>x.kind==='node')?.id || null,
      drawLineLayerId: L.find(x=>x.kind==='line')?.id || null,

      // 데이터
      nodes: [],   // {id,type,x,y,w,h,label,layerId}
      links: [],   // {id,from,to}
      paths: [],   // {id,layerId,points:[{x,y}]}
      seq: 1,

      // 선택/드래그 상태
      selectedId: null,
      dragging: { type:null, id:null, dx:0, dy:0 }, // node/path drag offsets in WORLD coords
      linkMode:false, pendingFrom:null,

      // 폴리라인 그리기
      drawPathMode:false, drawingPathId:null,

      // 줌/팬 상태
      zoomK: 1,           // scale
      panX: 0, panY: 0,   // translation in SCREEN coords
      panDragging: false, panStart: {sx:0, sy:0, px:0, py:0},

      // 라벨 편집
      editLabel: { visible:false, id:null, text:'' },
    };
  },

  computed: {
    nodeLayers(){ return this.layers.filter(l=>l.kind==='node'); },
    lineLayers(){ return this.layers.filter(l=>l.kind==='line'); },

    visibleNodes() {
      const vis = new Set(this.layers.filter(l=>l.visible).map(l=>l.id));
      return this.nodes.filter(n=>vis.has(n.layerId));
    },
    visibleRectNodes(){ return this.visibleNodes.filter(n=>n.type==='rect'); },
    visibleTriNodes(){ return this.visibleNodes.filter(n=>n.type==='tri'); },
    visibleCircleNodes(){ return this.visibleNodes.filter(n=>n.type==='circle'); },
    visibleTextNodes(){ return this.visibleNodes.filter(n=>n.type==='text'); },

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
      const cursor = this.panDragging ? 'grabbing' : 'default';
      return `position:absolute;inset:0;background:#fff;user-select:none;cursor:${cursor};`;
    },

    // 라벨 입력 위치(월드→스크린 보정)
    editLabelStyle() {
      if (!this.editLabel.visible) return {};
      const nd = this.nodes.find(n => n.id === this.editLabel.id);
      if (!nd) return {};
      const baseY = (nd.type==='rect'? nd.h/2 : nd.type==='tri'? nd.h*0.7 : nd.h/2);
      const worldX = nd.x + nd.w/2, worldY = nd.y + baseY;
      const left = this.panX + worldX * this.zoomK - 60;
      const top  = this.panY + worldY * this.zoomK - 12;
      return `position:absolute;left:${left}px;top:${top}px;width:120px;height:24px;border:1px solid #1976d2;border-radius:6px;padding:2px 6px;`;
    },
  },
  mounted() {
    window.addEventListener('keydown', this.onKeyDown);
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKeyDown);
  },
  methods: {
    onKeyDown(e){
      // 편집창 열려 있으면 Enter/Escape는 기존 로직으로 처리되므로 스킵
      if (this.editLabel.visible) return;

      // ✅ F2: 선택된 노드 라벨 편집 시작
      if (e.key === 'F2' && this.selectedId){
        const nd = this.nodeById(this.selectedId);
        if (nd) this.beginEditLabel(this.selectedId);
      }
    },
    layerOf(id){ return this.layers.find(l=>l.id===id) || {}; },
    layerCounts(ly){
      const ns = this.nodes.filter(n=>n.layerId===ly.id).length;
      const ps = this.paths.filter(p=>p.layerId===ly.id).length;
      return { total: ns+ps };
    },

    // 화면좌표 → 월드좌표
    toWorld(evt){
      const r = this.$refs.svg.getBoundingClientRect();
      const sx = evt.clientX - r.left;
      const sy = evt.clientY - r.top;
      return { x: (sx - this.panX) / this.zoomK, y: (sy - this.panY) / this.zoomK };
    },

    // ===== 도형 추가 (기본 크기 축소) =====
    addNode(kind){
      const layerId = this.drawNodeLayerId;
      if (!layerId) return alert('노드 레이어를 선택하세요.');
      const id='n'+(this.seq++);
      const x=120+Math.random()*200, y=100+Math.random()*160;
      const size = { rect:[88,44], tri:[96,52], circle:[36,36], text:[120,24] };
      const [w,h] = size[kind] || [88,44];

      // 기본 라벨을 비워두고, 추가 직후 편집창 오픈
      this.nodes.push({ id, type:kind, x, y, w, h, label:'', layerId });
      this.selectedId = id;

      // 모든 모형에서 즉시 이름 편집 시작
      this.$nextTick(()=> this.beginEditLabel(id));
    },
    nodeById(id){ return this.nodes.find(n=>n.id===id) || null; },
    nodeCenter(id){
      const nd = this.nodes.find(n=>n.id===id); if(!nd) return {x:0,y:0};
      const yc = (nd.type==='rect'? nd.h/2 : nd.type==='tri'? nd.h*0.7 : nd.h/2);
      return { x: nd.x + nd.w/2, y: nd.y + yc };
    },

    // ===== 폴리라인 =====
    toggleDrawPathMode(){
      if (this.drawPathMode) this.finishDrawingPath();
      else { this.drawPathMode=true; this.startNewPath(); }
    },
    startNewPath(){
      const layerId = this.drawLineLayerId;
      if (!layerId) return alert('선 레이어를 선택하세요.');
      const id='p'+(this.seq++); this.paths.push({ id, layerId, points:[] });
      this.drawingPathId=id; this.selectedId=id;
    },
    finishDrawingPath(){ this.drawPathMode=false; this.drawingPathId=null; },
    polyPoints(p){ return p.points.map(pt=>`${pt.x},${pt.y}`).join(' '); },

    // ===== 마우스 인터랙션 =====
    onNodeMouseDown(nd, evt){
      // 링크 모드 처리 동일
      if (this.linkMode){
        if (!this.pendingFrom){ this.pendingFrom=nd.id; this.selectedId=nd.id; }
        else if (this.pendingFrom!==nd.id){ this.links.push({ id:'l'+(this.seq++), from:this.pendingFrom, to:nd.id }); this.pendingFrom=null; this.linkMode=false; }
        return;
      }
      const w = this.toWorld(evt);
      this.dragging={ type:'node', id:nd.id, dx:w.x - nd.x, dy:w.y - nd.y };
      this.selectedId=nd.id;

      // ✅ 더블클릭이면 언제든 이름 편집 시작 (모든 타입)
      if (evt.detail === 2) this.beginEditLabel(nd.id);
    },
    onPathMouseDown(p,evt){
      const w = this.toWorld(evt);
      this.dragging={ type:'path', id:p.id, dx:w.x, dy:w.y };
      this.selectedId=p.id;
    },
    onSvgMouseDown(evt){
      // 팬(중클릭 or 우클릭)
      if (evt.button===1 || evt.button===2){
        this.panDragging = true;
        const r = this.$refs.svg.getBoundingClientRect();
        this.panStart = { sx: evt.clientX - r.left, sy: evt.clientY - r.top, px: this.panX, py: this.panY };
        return;
      }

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

      if (!this.dragging.id) return;
      const w = this.toWorld(evt);
      if (this.dragging.type==='node'){
        const nd=this.nodes.find(n=>n.id===this.dragging.id);
        if (nd){ nd.x = w.x - this.dragging.dx; nd.y = w.y - this.dragging.dy; }
      } else if (this.dragging.type==='path'){
        const p=this.paths.find(pp=>pp.id===this.dragging.id);
        if (p){
          const ox = w.x - this.dragging.dx;
          const oy = w.y - this.dragging.dy;
          p.points.forEach(pt=>{ pt.x+=ox; pt.y+=oy; });
          this.dragging.dx = w.x; this.dragging.dy = w.y;
        }
      }
    },
    onSvgMouseUp(){
      this.dragging={ type:null, id:null, dx:0, dy:0 };
      this.panDragging = false;
    },
    onSvgDblClick(){ if (this.drawPathMode) this.finishDrawingPath(); },

    // ===== 줌 =====
    onSvgWheel(evt){
      const factor = (evt.deltaY>0)? (1/1.1) : 1.1;
      this.zoomAtPointer(factor, evt);
    },
    zoomBy(factor){
      // 가운데로 줌(툴바 버튼용)
      const r = this.$refs.svg.getBoundingClientRect();
      const fakeEvt = { clientX: r.left + r.width/2, clientY: r.top + r.height/2 };
      this.zoomAtPointer(factor, fakeEvt);
    },
    resetZoom(){ this.zoomK=1; this.panX=0; this.panY=0; },
    zoomAtPointer(factor, evt){
      const newK = Math.max(0.3, Math.min(5, this.zoomK * factor));
      const r = this.$refs.svg.getBoundingClientRect();
      const sx = evt.clientX - r.left, sy = evt.clientY - r.top;
      // 줌 중심 불변 유지: 화면좌표 -> 월드좌표 고정
      const wx = (sx - this.panX) / this.zoomK;
      const wy = (sy - this.panY) / this.zoomK;
      this.zoomK = newK;
      this.panX = sx - wx * this.zoomK;
      this.panY = sy - wy * this.zoomK;
    },

    // ===== 기타 =====
    toggleLinkMode(){ this.linkMode=!this.linkMode; this.pendingFrom=null; },
    deleteSelected(){
      const id=this.selectedId; if (!id) return;
      const before=this.nodes.length;
      this.nodes=this.nodes.filter(n=>n.id!==id);
      if (this.nodes.length===before){ this.paths=this.paths.filter(p=>p.id!==id); }
      this.links=this.links.filter(l=>l.from!==id && l.to!==id);
      this.selectedId=null;
    },
    beginEditLabel(id){
      const nd=this.nodes.find(n=>n.id===id); if(!nd) return;
      this.editLabel={ visible:true, id, text:nd.label||'' };
      this.$nextTick(()=> this.$refs.labelInput?.focus());
    },
    applyLabel(){
      const id=this.editLabel.id; const nd=this.nodes.find(n=>n.id===id);
      if (nd) nd.label=this.editLabel.text;
      this.editLabel={ visible:false, id:null, text:'' };
    },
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
