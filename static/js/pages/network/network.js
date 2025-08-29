// static/js/pages/network/network.js
// 네트워크 모식도 편집기 (지도 오버레이 버전)
// - 오른쪽 작업영역: OpenLayers Map + SVG Overlay
// - 좌표 저장: 지도 좌표(EPSG:3857)
// - 화면표시: 픽셀(SVG)로 변환하여 렌더
// - Undo/Redo, F2 라벨편집, Esc/Enter, Delete, 링크연결 등 기존 흐름 유지
// - PNG 저장: (1) 지도+오버레이 합성 시도 → 실패 시 (2) 오버레이만 저장
// - SHP 저장/불러오기: 지도 좌표 기준으로 내보내기/불러오기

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

        <!-- 지도 줌 컨트롤 -->
        <div style="margin-left:auto;display:flex;gap:6px;align-items:center;">
          <button class="btn btn-sm btn-light" @click="zoomMap(-1)">−</button>
          <span style="min-width:56px;text-align:center;font-size:12px;color:#555;">Z {{ viewZoom }}</span>
          <button class="btn btn-sm btn-light" @click="zoomMap(+1)">+</button>
          <button class="btn btn-sm btn-outline-secondary" @click="fitToContent">맞춤</button>
        </div>

        <!-- 폴리라인 그리는 중일 때만 표시: 점 되돌리기/취소 -->
        <div v-if="drawPathMode" style="display:flex;gap:6px;align-items:center;">
          <button class="btn btn-sm btn-outline-secondary" @click="undoDrawingPathStep">점 되돌리기</button>
          <button class="btn btn-sm btn-outline-danger" @click="cancelDrawingPath">그리기 취소(Esc)</button>
          <span style="font-size:12px;color:#666;">Enter 로 종료</span>
        </div>
      </div>

      <div style="flex:1;display:flex;height:100%;">
        <!-- ───────────────── 좌측 레이어 패널 ───────────────── -->
        <div style="width:300px;border-right:1px solid #ddd;padding:10px;overflow:auto;">
          <div v-for="(ly, i) in layers" :key="ly.id"
               style="border:1px solid #e0e0e0;border-radius:8px;padding:8px 10px;margin-bottom:8px;background:#fafafa;">
            <div style="display:flex;align-items:center;gap:8px;">
              <input type="checkbox" v-model="ly.visible" />
              <svg width="24" height="20" style="flex:none">
                <template v-if="ly.kind==='line'">
                  <polyline points="2,16 9,5 22,12" fill="none"
                            :stroke="ly.stroke" :stroke-width="ly.strokeWidth"
                            :stroke-dasharray="ly.dashed?'6,4':null"/>
                  <defs>
                    <marker :id="'m-'+i" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                      <path d="M 0 0 L 10 5 L 0 10 z" :fill="ly.stroke"></path>
                    </marker>
                  </defs>
                  <polyline v-if="ly.arrow" points="2,16 9,5 22,12" fill="none"
                            :stroke="ly.stroke" :stroke-width="ly.strokeWidth"
                            :marker-end="'url(#m-'+i+')'"/>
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
        </div>

        <!-- ───────────────── 우측 지도 + SVG 오버레이 ───────────────── -->
        <div style="flex:1;position:relative;">
          <!-- 지도 -->
          <div ref="map" id="network-map" style="position:absolute;inset:0; background:#fff;"></div>

          <!-- SVG 오버레이 -->
          <svg v-if="false" ref="svg" id="diagram"
               :width="overlayW" :height="overlayH"
               :style="svgStyle"
               @mousedown="onSvgMouseDown" @mousemove="onSvgMouseMove" @mouseup="onSvgMouseUp" @dblclick="onSvgDblClick">
            <!-- [팁] Space 누르는 동안 pointer-events:none → 지도 팬/줌 원활 -->
            <g>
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
                    style="pointer-events:all;cursor:move"
                    @mousedown.stop="onPathMouseDown(p, $event)"
                  />
                  <!-- 하천(ly_river) 또는 showLabel=true 인 레이어만 라벨 출력 -->
                  <g v-if="layerOf(p.layerId).showLabel || p.layerId === 'ly_river'"
                     :transform="translatePixel(pathLabelPixel(p))"
                     style="cursor:move;pointer-events:all"
                     @mousedown.stop="onLabelMouseDown('path', p, $event)">
                    <rect x="-70" y="-16" width="140" height="22"
                          fill="white" fill-opacity="0.001"></rect>
                    <text text-anchor="middle" font-size="12"
                          :fill="layerOf(p.layerId).stroke">
                      {{ p.label || layerOf(p.layerId).name }}
                    </text>
                  </g>
                </g>
              </g>

              <!-- ▸ 노드(도형 레이어) + 라벨 -->
              <g v-for="nd in visibleNodes" :key="nd.id"
                 :transform="nodeScreenTransform(nd)"
                 style="pointer-events:all;cursor:move"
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

                <!-- 노드 라벨 -->
                <template v-if="nd.type!=='text'">
                  <text
                    :x="nd.w/2 + (nd.labelDx||0)"
                    :y="labelY(nd) + (nd.labelDy||0)"
                    text-anchor="middle"
                    font-size="12"
                    style="cursor:text;pointer-events:all"
                    @mousedown.stop="onLabelMouseDown('node', nd, $event)">
                    {{ nd.label }}
                  </text>
                </template>
              </g>

              <!-- ▸ 링크(노드↔노드) -->
              <g>
                <line
                  v-for="ln in visibleLinks" :key="ln.id"
                  v-bind="linkPixelAttrs(ln)"
                  @mousedown.stop="onLinkMouseDown(ln, $event)"
                  style="pointer-events:all;cursor:move"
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
    // 초기 레이어 정의(기존과 동일)  :contentReference[oaicite:3]{index=3}
    const L = [
      { id:'ly_river',  name:'하천',      kind:'line', stroke:'#00a7e1', strokeWidth:3, dashed:false, arrow:false, visible:true, showLabel:true },
      { id:'ly_dosu',   name:'도수',      kind:'line', stroke:'#2e7d32', strokeWidth:2, dashed:false, arrow:true , visible:true },
      { id:'ly_yuchul', name:'유출/침투', kind:'line', stroke:'#2e7d32', strokeWidth:2, dashed:true , arrow:false, visible:true },
      { id:'ly_chiip',  name:'취입수로',  kind:'line', stroke:'#e53935', strokeWidth:2, dashed:false, arrow:true , visible:true },
      { id:'ly_hoegwi', name:'회귀수',    kind:'line', stroke:'#e53935', strokeWidth:2, dashed:true , arrow:false, visible:true },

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
      // 지도
      layers: L,
      selectedLayerId: L[0].id,

      linkMode: false,
      selectedId: null,
      viewZoom: 0,

      // OpenLayers
      map: null,
      view: null,
      base: null,

      // 레이어별 벡터
      vectorSources: {},   // { layerId: VectorSource }
      vectorLayers: {},    // { layerId: VectorLayer }

      // 링크(노드↔노드)는 별도
      linkSource: null,
      linkLayer: null,

      // 인터랙션
      select: null,
      modify: null,
      translate: null,
      draw: null,              // 폴리라인 그릴 때만 활성

      // 편집/undo
      history: [],
      future: [],

      // 상태
      drawPathMode: false,
      _transBefore: {},

      // 라벨 편집 공용
      editLabel: { visible:false, kind:null, fid:null, text:'' },

      labelHandleSource: null,
      labelHandleLayer: null,
      labelTranslate: null,

      spaceDown: false,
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
      const layerVis = new Set(this.layers.filter(l=>l.visible && l.kind==='line').map(l=>l.id));
      const presentNodeIds = new Set(this.nodes.map(n=>n.id));
      return this.links.filter(l =>
        layerVis.has(l.layerId) &&
        presentNodeIds.has(l.from) &&
        presentNodeIds.has(l.to)
      );
    },

    svgStyle(){
      // Space 누르는 동안은 지도에 포인터 이벤트를 넘긴다
      const pe = (this.spaceDown && !this.drawPathMode && !this.editLabel.visible) ? 'none' : 'auto';
      return `position:absolute;inset:0;user-select:none;pointer-events:${pe};`;
    },

    editLabelStyle(){
      if (!this.editLabel.visible || !this.map) return {};
      const fid = this.editLabel.fid;
      if (!fid) return {};                                // ★ fid 없으면 바로 종료

      // 1) 노드 라벨 박스
      const nf = this.findNodeFeatureById(fid);
      if (nf){
        const c = nf.getGeometry().getCoordinates();
        const px = this.map.getPixelFromCoordinate(c);
        return `position:absolute;left:${px[0]-80}px;top:${px[1]+24-12}px;width:160px;height:24px;border:1px solid #1976d2;border-radius:6px;padding:2px 6px;background:#fff;`;
      }

      // 2) 선/링크 라벨 박스
      let lf = this.linkSource?.getFeatureById(fid) || null;
      if (!lf){
        for (const ly of this.layers){
          const t = this.vectorSources?.[ly.id]?.getFeatureById(fid);
          if (t){ lf = t; break; }
        }
      }
      if (!lf) return {};                                  // ★ 못 찾으면 종료

      const g = lf.getGeometry();
      const mid = g.getCoordinateAt ? g.getCoordinateAt(0.5)
                                    : g.getCoordinates()[Math.floor(g.getCoordinates().length/2)];
      const px = this.map.getPixelFromCoordinate(mid);
      return `position:absolute;left:${px[0]-80}px;top:${px[1]-12}px;width:160px;height:24px;border:1px solid #1976d2;border-radius:6px;padding:2px 6px;background:#fff;`;
    },

    
  },

  mounted(){
    // 지도 초기화
    this.initMap();
    window.addEventListener('resize', this.syncOverlaySize);

    // 전역 키 이벤트 + 초기 스냅샷
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    // this.pushHistory();
  },
  beforeUnmount(){
    window.removeEventListener('resize', this.syncOverlaySize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  },

  methods: {
    /* ───────────── 지도/좌표 유틸 ───────────── */
    initMap(){
      // === 1) 맵/베이스 ===
      this.view = new ol.View({ center: ol.proj.fromLonLat([127.0, 37.5]), zoom: 7 });
      this.base = new ol.layer.Tile({ source: new ol.source.OSM() }); // 온라인 OSM. 오프라인이면 흰 배경.
      this.map  = new ol.Map({ target: this.$refs.map, layers: [this.base], view: this.view });

      // === 2) 벡터 레이어 준비(레이어별) ===
      this.layers.forEach(ly=>{
        const src = new ol.source.Vector();
        const vl  = new ol.layer.Vector({
          source: src,
          visible: !!ly.visible,
          style: this.makeStyleForLayer(ly),
        });
        this.vectorSources[ly.id] = src;
        this.vectorLayers[ly.id]  = vl;
        this.map.addLayer(vl);
      });

      // === 3) 링크 레이어 ===
      this.linkSource = new ol.source.Vector();
      this.linkLayer  = new ol.layer.Vector({
        source: this.linkSource,
        style: (f) => {
          const lid = f.get('layerId');
          const baseLy = this.layerOf(lid) || { stroke:'#555', strokeWidth:2, dashed:false, arrow:true, kind:'line' };
          return this.makeStyleForLayer(baseLy)(f);
        }
      });
      this.map.addLayer(this.linkLayer);

      // === 4) 선택/수정/이동 ===
      // 선택
      this.select = new ol.interaction.Select({
        hitTolerance: 6,
        // ★ 라벨 핸들(파란 점)은 선택 대상에서 제외
        filter: (feature, layer) => !feature.get('handleFor')
      });
      this.map.addInteraction(this.select);

      // ▼ Alt 드래그일 때만 버텍스 수정 허용
      this.modify = new ol.interaction.Modify({
        features: this.select.getFeatures(),
        condition: (e)=> !!e.originalEvent && e.originalEvent.altKey,
        // condition: ()=> true,
        deleteCondition: (e)=> !!e.originalEvent && e.originalEvent.shiftKey
      });
      this.map.addInteraction(this.modify);

      // ▼ 기본은 이동(Translate)
      this.translate = new ol.interaction.Translate({
        features: this.select.getFeatures(),
        hitTolerance: 1
      });
      this.map.addInteraction(this.translate);

      // 1) 핸들 레이어 생성/추가
      this.labelHandleSource = new ol.source.Vector();
      this.labelHandleLayer  = new ol.layer.Vector({
        source: this.labelHandleSource,
        style: new ol.style.Style({
          image: new ol.style.Circle({
            radius: 5,
            fill:  new ol.style.Fill({ color: '#1976d2' }),
            stroke:new ol.style.Stroke({ color: '#fff', width: 2 })
          })
        })
      });
      this.labelHandleLayer.setZIndex(9999); 
      this.map.addLayer(this.labelHandleLayer);

      // 2) 핸들 전용 Translate 생성/추가
      this.labelTranslate = new ol.interaction.Translate({
        filter: (feature, layer) => !!feature && !!feature.get('handleFor'),
        hitTolerance: 14
      });
      this.map.addInteraction(this.labelTranslate);

      // 3) ★ 우선순위를 “맨 앞으로” 올리기 (핸들이 먼저 이벤트 받게)
      {
        const inters = this.map.getInteractions();
        inters.remove(this.modify);
        inters.insertAt(1, this.modify);
        const arr = inters.getArray();
        const idx = arr.indexOf(this.labelTranslate);
        if (idx >= 0) inters.remove(this.labelTranslate);
        inters.insertAt(0, this.labelTranslate);
        // ── 핸들 Hover/Click 시 본체 Translate 잠시 비활성화 ──
        this._hoverHandle = false;

        // 마우스가 핸들 위에 올라오면 라인 Translate 비활성화
        this.map.on('pointermove', (evt)=>{
          const onHandle = !!this.map.forEachFeatureAtPixel(
            evt.pixel,
            (f,l)=> f && f.get('handleFor'),
            { layerFilter: l => l === this.labelHandleLayer, hitTolerance: 12 }
          );
          this._hoverHandle = onHandle;
          if (onHandle){
            this.translate && this.translate.setActive(false);
            this.map.getTargetElement().style.cursor = 'grab';
          }else{
            this.translate && this.translate.setActive(true);
            this.map.getTargetElement().style.cursor = '';
          }
        });

        // 혹시 pointermove 없이 곧장 눌렀을 때도 가드
        this.map.on('pointerdown', (evt)=>{
          const onHandle = !!this.map.forEachFeatureAtPixel(
            evt.pixel,
            (f,l)=> f && f.get('handleFor'),
            { layerFilter: l => l === this.labelHandleLayer, hitTolerance: 12 }
          );
          if (onHandle) this.translate && this.translate.setActive(false);
        });

        this.map.on('pointerup', ()=>{
          if (!this._hoverHandle){
            this.translate && this.translate.setActive(true);
          }
        });
      }

      // 선택 바뀔 때 핸들 생성/정리
      this.select.on('select', ()=>{
        const f = this.select.getFeatures().item(0) || null;
        this.selectedId = f ? f.getId() : null;
        this.refreshLabelHandles();
      });

      // 핸들을 옮기면 대상 피처의 라벨 좌표(labelCoord) 갱신
      this.labelTranslate.on('translateend', (e)=>{
        e.features.forEach(h=>{
          const targetId = h.get('handleFor');
          const coord    = h.getGeometry().getCoordinates();
          const feat     = this.findAnyFeatureById(targetId);
          if (!feat) return;
          feat.set('labelCoord', coord);
          feat.changed();
          const lid = feat.get('layerId');
          if (lid && this.vectorLayers[lid]) this.vectorLayers[lid].changed();
        });
        this.pushUndo({ type:'label-move' });
      });
      // Translate: 드래그 이동 전/후 → 링크 재계산 + Undo 스냅샷
      this.translate.on('translatestart', (e)=>{
        this._transBefore = {};
        e.features.forEach(f=>{
          this._transBefore[f.getId()] = f.getGeometry().clone();
        });
      });

      this.translate.on('translateend', (e) => {
        e.features.forEach(f => {
          const beforeGeom = this._transBefore && this._transBefore[f.getId()];
          const afterGeom  = f.getGeometry();
          if (!beforeGeom || !afterGeom) return;

          // Δx, Δy 계산 (Point와 LineString만 고려)
          let dx = 0, dy = 0;
          if (afterGeom.getType() === 'Point') {
            const [x0,y0] = beforeGeom.getCoordinates();
            const [x1,y1] = afterGeom.getCoordinates();
            dx = x1 - x0; dy = y1 - y0;
          } else if (afterGeom.getType() === 'LineString') {
            const b0 = beforeGeom.getCoordinates()[0];
            const a0 = afterGeom.getCoordinates()[0];
            if (b0 && a0) { dx = a0[0] - b0[0]; dy = a0[1] - b0[1]; }
          }

          // 라벨 좌표가 있으면 같이 이동
          const lc = f.get('labelCoord');
          if (Array.isArray(lc) && lc.length >= 2) {
            f.set('labelCoord', [lc[0] + dx, lc[1] + dy]);
            f.changed();
            const lid = f.get('layerId');
            if (lid && this.vectorLayers[lid]) this.vectorLayers[lid].changed();
          }
        });

        this._transBefore = {};
        this.refreshLabelHandles();  // 파란 점(핸들)도 새 위치로
        this.refreshAllLinks();      // 기존 코드 유지
        this.pushUndo({ type:'modify' });
      });

      // Modify: 버텍스 편집 전/후 → 링크 재계산 + Undo 스냅샷
      this.modify.on('modifystart', (e)=>{
        this._transBefore = {};
        e.features.forEach(f=>{
          this._transBefore[f.getId()] = f.getGeometry().clone();
        });
      });

      this.modify.on('modifyend', (e)=>{
        e.features.forEach(f=>{
          const beforeGeom = this._transBefore && this._transBefore[f.getId()];
          if (beforeGeom){
            // (로그만 필요하면 참고) this.snapshotFeature(f, beforeGeom); this.snapshotFeature(f);
          }
        });
        this._transBefore = {};
        this.refreshAllLinks();           // 링크 라인 좌표 갱신
        this.pushUndo({ type:'modify' }); // 전체 스냅샷 저장(Undo)
      });

      // 줌 숫자 갱신 + 핸들 재배치
      this.viewZoom = Math.round(this.view.getZoom());
      this.view.on('change:resolution', () => {
        this.viewZoom = Math.round(this.view.getZoom());
        this.refreshLabelHandles();
      });
      this.map.on('moveend', () => this.refreshLabelHandles());
    },
    syncOverlaySize(){
      const r = this.$refs.map.getBoundingClientRect();
      this.overlayW = Math.max(1, Math.round(r.width));
      this.overlayH = Math.max(1, Math.round(r.height));
      this.$forceUpdate();
    },

    mapCoordFromEvent(evt){
      if (!this.map) return [0, 0];
      const r = this.$refs.svg.getBoundingClientRect();
      const pixel = [evt.clientX - r.left, evt.clientY - r.top];
      return this.map.getCoordinateFromPixel(pixel) || [0, 0];
    },
    pixelFromCoord(coord){
      if (!this.map) return [0, 0];
      const px = this.map.getPixelFromCoordinate(coord);
      return px || [0, 0];
    },

    translatePixel(pt){ return `translate(${pt.x},${pt.y})`; },
    snapshotFeature(f, beforeGeom){
      const g = beforeGeom || f.getGeometry();
      const props = { ...f.getProperties() }; delete props.geometry;
      return { id:f.getId(), layerId:f.get('layerId'), props, geom:g.clone().getCoordinates(), geomType:g.getType() };
    },
    // 선택된 피처에 맞춰 핸들(파란 점) 생성/이동
    refreshLabelHandles(){
      if (!this.map) return;
      this.labelHandleSource.clear();

      const sel = this.select.getFeatures().getArray();
      sel.forEach(f=>{
        const g = f.getGeometry();
        const id = f.getId();
        if (!g || !id) return;

        // 1) 라인: 중앙 or 기존 anchor
        if (g.getType() === 'LineString'){
          const anchor = f.get('labelCoord') || g.getCoordinateAt(0.5);
          const h = new ol.Feature(new ol.geom.Point(anchor));
          h.setId('lh_'+id);
          h.setProperties({ handleFor:id, handleKind:'line' });
          this.labelHandleSource.addFeature(h);
          return;
        }

        // 2) 노드: 기본은 노드 아래쪽(픽셀 오프셋) → 지도좌표로 환산
        if (g.getType() === 'Point'){
          const anchor = f.get('labelCoord') || this.defaultNodeLabelCoord(f);
          const h = new ol.Feature(new ol.geom.Point(anchor));
          h.setId('nh_'+id);
          h.setProperties({ handleFor:id, handleKind:'node' });
          this.labelHandleSource.addFeature(h);
        }
      });
    },

    // 노드 기본 라벨 위치를 픽셀 기준으로 계산해 지도좌표로 변환
    defaultNodeLabelCoord(f){
      const c = f.getGeometry().getCoordinates();             // 지도 좌표
      const px = this.map.getPixelFromCoordinate(c);          // 픽셀
      const h  = f.get('h') || 44;
      const p2 = [ px[0], px[1] + Math.round(h/2) + 12 ];     // 아래쪽으로 오프셋
      return this.map.getCoordinateFromPixel(p2);
    },

    // 모든 레이어에서 id로 피처 찾기(링크 포함)
    findAnyFeatureById(id){
      let f = this.linkSource?.getFeatureById(id) || null;
      if (f) return f;
      for (const ly of this.layers){
        const ff = this.vectorSources?.[ly.id]?.getFeatureById(id);
        if (ff) return ff;
      }
      return null;
    },

    /* ───────────── 일반 헬퍼/레이어 ───────────── */
    layerOf(id){ return this.layers.find(l=>l.id===id) || {}; },

    layerCounts(ly){
      const src = this.vectorSources?.[ly.id];
      if (!src) return { total: 0 };
      const fs = src.getFeatures();
      if (ly.kind === 'node') return { total: fs.filter(f => f.getGeometry()?.getType() === 'Point').length };
      if (ly.kind === 'line') return { total: fs.filter(f => f.getGeometry()?.getType() === 'LineString').length };
      return { total: fs.length };
    },

    diamondPoints(w,h){ return `0,${h/2} ${w/2},0 ${w},${h/2} ${w/2},${h}`; },
    labelBaseY(nd){ return (nd.type==='rect'? nd.h/2 : nd.type==='tri'? nd.h*0.7 : nd.h/2); },
    labelY(nd){ return this.labelBaseY(nd) + 4; },

    nodeCenterPixel(nd){
      const [x,y] = [nd.x, nd.y];
      const p = this.pixelFromCoord([x,y]);
      return { x: p[0], y: p[1] };
    },
    nodeScreenTransform(nd){
      const cp = this.nodeCenterPixel(nd);
      const tx = cp.x - nd.w/2;
      const ty = cp.y - this.labelBaseY(nd);
      return this.translatePixel({x:tx, y:ty});
    },
    makeStyleForLayer(ly){
      const stroke = new ol.style.Stroke({
        color: ly.stroke || '#555',
        width: ly.strokeWidth || 2,
        lineDash: ly.dashed ? [8,6] : undefined,
      });
      const fill = new ol.style.Fill({ color: ly.fill || 'rgba(255,255,255,0.001)' });
      const self = this;
      // 선(경로/링크)
      if (ly.kind === 'line'){
        return (f, res) => {
          const wantLabel = (ly.showLabel === true) || (f.get('label') !== undefined);
          const labelText = String(f.get('label') || ly.name || '');
          const labelAt   = f.get('labelCoord');               // ★ 앵커가 있으면 점 배치
          const base = new ol.style.Style({
            stroke: new ol.style.Stroke({
              color: ly.stroke || '#555',
              width: ly.strokeWidth || 2,
              lineDash: ly.dashed ? [8,6] : undefined,
            })
          });

          const out = [base];

          if (wantLabel && labelText){
            if (labelAt){ // 지정 좌표에 고정
              out.push(new ol.style.Style({
                geometry: () => new ol.geom.Point(labelAt),
                text: new ol.style.Text({
                  text: labelText,
                  font: '12px sans-serif',
                  fill: new ol.style.Fill({ color: ly.stroke || '#333' }),
                  overflow: true,
                  scale: this.textScaleFromResolution(res)
                })
              }));
            } else { // 라인 따라 배치(기존)
              base.setText(new ol.style.Text({
                text: labelText,
                font: '12px sans-serif',
                fill: new ol.style.Fill({ color: ly.stroke || '#333' }),
                placement: 'line',
                overflow: true,
                scale: this.textScaleFromResolution(res)
              }));
            }
          }

          // 화살표면 LineString 끝점에 RegularShape(삼각형) 추가
          if (ly.arrow){
            const geom = f.getGeometry();
            if (geom && geom.getType()==='LineString'){
              const coords = geom.getCoordinates();
              if (coords.length >= 2){
                const p1 = coords[coords.length-2], p2 = coords[coords.length-1];
                const rot = Math.atan2(p2[1]-p1[1], p2[0]-p1[0]);
                out.push(new ol.style.Style({
                  geometry: new ol.geom.Point(p2),
                  image: new ol.style.RegularShape({ points:3, radius:7, rotation: rot, fill: new ol.style.Fill({ color: ly.stroke || '#555' }) })
                }));
              }
            }
          }
          return out;
        };
      }

      // 노드(도형) — 중심 좌표(Point) 기준, 픽셀 크기를 해상도로 환산해서 폴리곤/심벌 생성
      return (f, res) => {
        const type   = f.get('type') || ly.shape || 'rect';
        const hollow = !!f.get('hollow');
        const w = f.get('w') || 88, h = f.get('h') || 44;
        const label = f.get('label') || '';

        // 1) 도형
        let imageStyle = null;
        let geomStyle  = null;

        if (type === 'circle'){
          imageStyle = new ol.style.Circle({
            radius: Math.min(w,h)/2,
            stroke: new ol.style.Stroke({ color: ly.stroke || '#333', width: ly.strokeWidth||2 }),
            fill: hollow ? undefined : new ol.style.Fill({ color: ly.fill || '#fff' })
          });
        } else if (type === 'tri' || type === 'diamond' || type==='star'){
          const points = (type==='tri')? 3 : (type==='star')? 5 : 4;
          const rotation = (type==='diamond')? Math.PI/4 : 0;
          imageStyle = new ol.style.RegularShape({
            points,
            radius: Math.max(w,h)/2,
            radius2: (type==='star')? Math.max(w,h)/4 : undefined,
            angle: rotation,
            stroke: new ol.style.Stroke({ color: ly.stroke || '#333', width: ly.strokeWidth||2 }),
            fill: (type==='star' || hollow) ? undefined : new ol.style.Fill({ color: ly.fill || '#fff' })
          });
        } else {
          // rect (픽셀 w/h 유지 → 해상도*픽셀 = 지도단위 폭/높이)
          const halfW = (w/2) * res, halfH = (h/2) * res;
          geomStyle = (geom) => {
            const c = geom.getCoordinates(); // [x,y]
            return ol.geom.Polygon.fromExtent([c[0]-halfW, c[1]-halfH, c[0]+halfW, c[1]+halfH]);
          };
        }

        const styles = [];
        if (imageStyle){
          styles.push(new ol.style.Style({ image: imageStyle }));
        }
        if (geomStyle){
          styles.push(new ol.style.Style({
            geometry: (feat)=> geomStyle(feat.getGeometry()),
            stroke: new ol.style.Stroke({ color: ly.stroke || '#333', width: ly.strokeWidth||2 }),
            fill: hollow ? undefined : new ol.style.Fill({ color: ly.fill || '#fff' })
          }));
        }

        // 2) 라벨
        if (label){
          const labelAt = f.get('labelCoord'); // ★ 있으면 좌표 고정
          if (labelAt){
            styles.push(new ol.style.Style({
              geometry: () => new ol.geom.Point(labelAt),
              text: new ol.style.Text({
                text: String(label),
                font: '12px sans-serif',
                fill: new ol.style.Fill({ color: ly.stroke || '#333' }),
                textAlign: 'center',
                scale: self.textScaleFromResolution(res)
              })
            }));
          } else {
            styles.push(new ol.style.Style({
              text: new ol.style.Text({
                text: String(label),
                font: '12px sans-serif',
                fill: new ol.style.Fill({ color: ly.stroke || '#333' }),
                offsetY: Math.round(h/2)+12,
                textAlign: 'center',
                scale: self.textScaleFromResolution(res)
              })
            }));
          }
        }
        return styles;
      };
    },
    textScaleFromResolution(res){
      // EPSG:3857 기준 zoom0 해상도
      const MAX_RES = 156543.03392804097;
      const zoom = Math.log2(MAX_RES / res);
      let s = 1 + (zoom - 7) * 0.08;   // Z7을 기준으로 ±8%/zoom
      if (s < 0.85) s = 0.85;
      if (s > 1.60) s = 1.60;
      return s;
    },
    /* ───────────── Undo/Redo ───────────── */
    pushUndo(entry){
      this.history.push(JSON.stringify(this.dumpAll()));
      this.future = [];
    },
    pushHistory(){
      const snap = JSON.stringify({ nodes:this.nodes, paths:this.paths, links:this.links, seq:this.seq });
      this.history.push(snap);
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
      this.$nextTick(()=> this.$forceUpdate());
    },
    undoHistory(){
      if (this.history.length<2) return;
      const cur = this.history.pop(); this.future.push(cur);
      const prev = this.history[this.history.length-1];
      this.restoreAll(JSON.parse(prev));
    },
    redoHistory(){
      if (!this.future.length) return;
      const snap = this.future.pop();
      this.history.push(snap);
      this.restoreAll(JSON.parse(snap));
    },
    dumpAll(){
      // 모든 피처를 GeoJSON 비슷하게 뽑아내기
      const toF = (f)=>({
        id: f.getId(),
        layerId: f.get('layerId'),
        props: { ...f.getProperties(), geometry: undefined },
        geom: f.getGeometry().clone().getCoordinates(),
        geomType: f.getGeometry().getType()
      });

      const nodes = []; const paths = []; const links = [];
      this.layers.forEach(ly=>{
        const src = this.vectorSources[ly.id];
        src.getFeatures().forEach(f=>{
          const t = f.getGeometry().getType();
          if (t==='Point') nodes.push(toF(f));
          else paths.push(toF(f));
        });
      });
      this.linkSource.getFeatures().forEach(f=>links.push(toF(f)));
      return { nodes, paths, links };
    },
    restoreAll(snap){
      // 전부 비우고 다시 채움
      this.layers.forEach(ly=> this.vectorSources[ly.id].clear());
      this.linkSource.clear();

      const add = (arr, isLink=false)=>{
        arr.forEach(o=>{
          const geom = (o.geomType==='Point')
            ? new ol.geom.Point(o.geom)
            : new ol.geom.LineString(o.geom);
          const f = new ol.Feature(geom);
          if (o.id) f.setId(o.id);
          f.setProperties({ ...(o.props||{}), layerId:o.layerId });
          const lyId = o.layerId;
          (isLink? this.linkSource : this.vectorSources[lyId]).addFeature(f);
        });
      };
      add(snap.nodes, false);
      add(snap.paths, false);
      add(snap.links, true);

      this.refreshAllLinks();
    },
    /* ───────────── 추가/편집 ───────────── */
    addForSelectedLayer(){
      if (this.draw){ try{ this.map.removeInteraction(this.draw); }catch(_){} this.draw = null; }
      this.drawPathMode = false;
      this.translate && this.translate.setActive(true);
      this.modify    && this.modify.setActive(true);

      const ly = this.layerOf(this.selectedLayerId);
      if (!ly) return;

      if (ly.kind === 'node'){
        const center = this.view.getCenter();
        const f = new ol.Feature(new ol.geom.Point(center));
        const id = 'n_'+Date.now();
        f.setId(id);
        const base = { type: ly.shape||'rect', w:88, h:44, label:'', layerId: ly.id };
        if (ly.shape==='circle') base.w=base.h=36;
        if (ly.shape==='tri')   base.w=96, base.h=52;
        if (ly.shape==='star')  base.w=base.h=32;
        if (ly.shape==='diamond') base.w=base.h=44;
        if (ly.hollow) base.hollow = true;
        f.setProperties(base);

        this.vectorSources[ly.id].addFeature(f);
        this.pushUndo({ type:'add', featureId:id });
        // 선택
        this.select.getFeatures().clear(); this.select.getFeatures().push(f);
        // 라벨 즉시 편집하려면 ↓
        // this.beginEditLabel('node', f);
      } else {
        // 선(폴리라인) 그리기 토글
        if (this.drawPathMode){ this.finishDrawingPath(); return; }
        this.startDrawingPath(ly);
      }
    },
    startDrawingPath(ly){
      this.drawPathMode = true;

      // ★ 그리는 동안엔 이동/버텍스 편집 비활성화 (충돌 방지)
      this.translate && this.translate.setActive(false);
      this.modify    && this.modify.setActive(false);

      this.draw = new ol.interaction.Draw({
        type: 'LineString',
        source: this.vectorSources[ly.id],
        style: this.makeStyleForLayer(ly),
      });
      this.map.addInteraction(this.draw);

      this.draw.on('drawstart', ()=>{ this.select.getFeatures().clear(); });

      const cleanup = ()=>{
        // ★ 종료/취소 시 편집 인터랙션 복구
        this.translate && this.translate.setActive(true);
        this.modify    && this.modify.setActive(true);   // Alt 드래그로 버텍스 수정, 그냥 드래그는 이동
        if (this.draw){ this.map.removeInteraction(this.draw); this.draw = null; }
        this.drawPathMode = false;
        this.refreshLabelHandles();
      };

      this.draw.on('drawend', (e)=>{
        const f = e.feature;
        const id = 'p_'+Date.now();
        f.setId(id);
        f.setProperties({ layerId: ly.id, label: f.get('label') ?? '' });

        f.changed();
        this.vectorLayers[ly.id]?.changed();

        // 방금 그린 라인을 선택 → 바로 편집/라벨핸들 생성
        this.select.getFeatures().clear();
        this.select.getFeatures().push(f);
        this.selectedId = id;
        this.refreshLabelHandles();

        this.pushUndo({ type:'add', featureId:id });
        cleanup(); // ★ 반드시 복구
      });

      this.draw.on('drawabort', ()=>{ cleanup(); });

      const vp = this.map.getTargetElement();
      const onCtx = (ev) => {
        ev.preventDefault();
        // 🔧 오른쪽 클릭으로도 강제 종료
        if (this.draw) { try { this.draw.finishDrawing(); } catch(e){} }
      };
      vp?.addEventListener('contextmenu', onCtx, { once:true });
    },
    nodeById(id){ return this.nodes.find(n=>n.id===id) || null; },

    onNodeMouseDown(nd,evt){
      if (this.linkMode){
        if (!this.pendingFrom){
          this.pendingFrom=nd.id; this.selectedId=nd.id;
        } else if (this.pendingFrom!==nd.id){
          const lid = this.linkModeLayerId || 'ly_chiip';
          this.pushHistory();
          const lidNew = 'l'+(this.seq++);
          this.links.push({ id: lidNew, from:this.pendingFrom, to:nd.id, layerId: lid });
          this.selectedId = lidNew;
          this.pendingFrom=null; this.linkMode=false;
          return;
        }
        return;
      }
      // 드래그 시작(지도좌표 기준)
      const c = this.mapCoordFromEvent(evt);
      this.dragging={ type:'node', id:nd.id, dx:c[0]-nd.x, dy:c[1]-nd.y, moved:false };
      this.selectedId=nd.id;
      if (evt.detail===2) this.beginEditLabel('node', nd.id);
    },

    // 링크 픽셀 엔드포인트 계산(노드 w/h는 픽셀)
    linkPixelAttrs(ln){
      const from = this.nodeById(ln.from);
      const to   = this.nodeById(ln.to);
      if (!from || !to) return { x1:0,y1:0,x2:0,y2:0, stroke:'#555', 'stroke-width':2, 'marker-end':'url(#arrow)' };

      const c1 = this.nodeCenterPixel(from);
      const c2 = this.nodeCenterPixel(to);

      const dx = c2.x - c1.x, dy = c2.y - c1.y;
      const L  = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;

      const b1 = this.boundaryPixel(from,  ux,  uy);
      const b2 = this.boundaryPixel(to,   -ux, -uy);

      const x1 = c1.x + ux * b1;
      const y1 = c1.y + uy * b1;
      const x2 = c2.x - ux * b2;
      const y2 = c2.y - uy * b2;

      const ly = this.layerOf(ln.layerId) || {};
      return {
        x1, y1, x2, y2,
        stroke: ly.stroke || '#555',
        'stroke-width': ly.strokeWidth || 2,
        'stroke-dasharray': ly.dashed ? '8,6' : null,
        'marker-end': 'url(#arrow)'
      };
    },
    boundaryPixel(nd, ux, uy){
      const rx = nd.w/2, ry = this.labelBaseY(nd);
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

    /* ───────────── 폴리라인(경로) ───────────── */
    polyPoints(p){
      const arr = (p.points||[]).map(pt => {
        const px = this.pixelFromCoord([pt.x, pt.y]);
        return `${px[0]},${px[1]}`;
      });
      return arr.join(' ');
    },
    onPathMouseDown(p, evt){
      const c = this.mapCoordFromEvent(evt);
      this.dragging = { type:'path', id:p.id, lastCoord:{x:c[0], y:c[1]}, moved:false };
      this.selectedId = p.id;
      if (evt.detail === 2 && this.layerOf(p.layerId).showLabel) {
        this.beginEditLabel('path', p.id);
      }
    },
    finishDrawingPath(){ if (this.draw){ try{ this.draw.finishDrawing(); }catch(_){} } },

    /* ───────────── 마우스(드래그) / 더블클릭 / 배경 클릭 ───────────── */
    onSvgMouseDown(evt){
      // 배경 클릭 → 점 추가(그리기 중), 또는 선택해제
      if (evt.target === this.$refs.svg){
        if (this.drawPathMode && this.drawingPathId){
          const c = this.mapCoordFromEvent(evt);
          const p=this.paths.find(pp=>pp.id===this.drawingPathId);
          p?.points.push({x:c[0], y:c[1]});
        } else {
          this.selectedId = null;
        }
      }
    },
    onSvgMouseMove(evt){
      if (!this.dragging.id) return;
      const c = this.mapCoordFromEvent(evt);

      if (this.dragging.type==='node'){
        const nd=this.nodes.find(n=>n.id===this.dragging.id);
        if (nd){
          nd.x = c[0] - this.dragging.dx;
          nd.y = c[1] - this.dragging.dy;
          this.dragging.moved = true;
        }
      } else if (this.dragging.type==='path'){
        const p=this.paths.find(pp=>pp.id===this.dragging.id);
        if (p && this.dragging.lastCoord){
          const dx = c[0] - this.dragging.lastCoord.x;
          const dy = c[1] - this.dragging.lastCoord.y;
          p.points.forEach(pt=>{ pt.x+=dx; pt.y+=dy; });
          this.dragging.lastCoord = {x:c[0], y:c[1]};
          this.dragging.moved = true;
        }
      }

      // 라벨 드래그
      if (this.draggingLabel.kind){
        const d = { x:c[0]-this.draggingLabel.sx, y:c[1]-this.draggingLabel.sy };
        this.draggingLabel.moved = true;
        if (this.draggingLabel.kind === 'node'){
          const nd = this.nodes.find(n=>n.id===this.draggingLabel.id);
          if (nd){ nd.labelDx = this.draggingLabel.startDx + d.x * 0; nd.labelDy = this.draggingLabel.startDy + d.y * 0; }
          // 주의: 라벨 오프셋은 픽셀 기준이 직관적이라 지도좌표 변화는 적용하지 않음(=0 배율)
        } else {
          const p = this.paths.find(pp=>pp.id===this.draggingLabel.id);
          if (p && p.labelPos){ p.labelPos.x = this.draggingLabel.startPos.x + d.x;
                                p.labelPos.y = this.draggingLabel.startPos.y + d.y; }
        }
      }
    },
    onSvgMouseUp(){
      const movedObj = this.dragging.moved;
      const movedLabel = this.draggingLabel.moved;
      this.dragging={ type:null, id:null, dx:0, dy:0, moved:false, lastCoord:null };
      if (movedObj || movedLabel) this.pushHistory();
      this.draggingLabel = { kind:null, id:null, sx:0, sy:0, startDx:0, startDy:0, startPos:null, moved:false };
    },
    onSvgDblClick(){ if (this.drawPathMode) this.finishDrawingPath(); },

    /* ───────────── 라벨 ───────────── */
    pathLabelPos(p){
      if (p.labelPos && Number.isFinite(p.labelPos.x) && Number.isFinite(p.labelPos.y)) return p.labelPos;
      const pts = p.points || [];
      if (!pts.length) return {x:0, y:0};
      let x=0,y=0; for (const pt of pts){ x+=pt.x; y+=pt.y; }
      const n = pts.length;
      return { x: x/n, y: y/n };
    },
    pathLabelPixel(p){
      const pos = this.pathLabelPos(p);
      const px = this.pixelFromCoord([pos.x, pos.y - 6]); // 약간 위
      return { x:px[0], y:px[1] };
    },
    onLabelMouseDown(kind, obj, evt){
      const c = this.mapCoordFromEvent(evt);
      if (kind === 'node'){
        const nd = obj;
        this.selectedId = nd.id;
        this.draggingLabel = {
          kind:'node', id: nd.id,
          sx: c[0], sy: c[1],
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
          sx: c[0], sy: c[1],
          startDx: 0, startDy: 0,
          startPos: { x: pos.x, y: pos.y },
          moved:false
        };
        if (!p.labelPos) p.labelPos = { x: pos.x, y: pos.y };
      }
    },
    beginEditLabel(kind, target){
      // target 이 Feature 이면 그대로, id면 찾아서 Feature 로
      let feat = target;
      if (!feat || typeof feat.getId !== 'function'){
        feat = (kind === 'node')
          ? this.findNodeFeatureById(target)
          : this.findAnyFeatureById(target);
      }
      if (!feat) return; // 없으면 취소

      const fid = feat.getId();
      this.selectedId = fid || null;
      this.editLabel = {
        visible: true,
        kind,
        fid,
        text: feat.get('label') || ''
      };
      this.$nextTick(()=> this.$refs.labelInput?.focus());
    },
    applyLabel(){
      const {kind, fid, text} = this.editLabel;
      if (!fid){ this.editLabel = { visible:false, kind:null, fid:null, text:'' }; return; } // ★ 가드

      let f = null;
      if (kind === 'node'){
        f = this.findNodeFeatureById(fid);
      } else {
        f = this.linkSource?.getFeatureById(fid) || null;
        if (!f){
          for (const ly of this.layers){
            const ff = this.vectorSources?.[ly.id]?.getFeatureById(fid);
            if (ff && ff.getGeometry()?.getType() === 'LineString'){ f = ff; break; }
          }
        }
      }

      if (f){
        f.set('label', text || '');
        f.changed();                             // ★ 스타일 재평가
        const lid = f.get('layerId');
        if (lid && this.vectorLayers[lid]) this.vectorLayers[lid].changed();
        this.pushUndo({ type:'label', featureId: fid });
      }

      this.editLabel = { visible:false, kind:null, fid:null, text:'' };
      this.refreshLabelHandles();
    },

    /* ───────────── 링크/삭제 ───────────── */
    onLinkMouseDown(ln){ this.selectedId = ln.id; },
    toggleLinkMode(){
      // 간단: 선택된 노드 2개면 링크 추가
      const feats = this.select.getFeatures().getArray().filter(f=>f.getGeometry().getType()==='Point');
      if (feats.length===2){
        const [a,b]=feats;
        const ly = this.layerOf(this.selectedLayerId);
        const linkLyId = (ly && ly.kind==='line') ? ly.id : 'ly_chiip';
        const f = new ol.Feature(new ol.geom.LineString([a.getGeometry().getCoordinates(), b.getGeometry().getCoordinates()]));
        const id = 'l_'+Date.now();
        f.setId(id);
        f.setProperties({ layerId: linkLyId, fromId: a.getId(), toId: b.getId() });
        this.linkSource.addFeature(f);
        this.pushUndo({ type:'add', featureId:id });
      } else {
        alert('링크를 만들려면 노드를 두 개 선택하세요.');
      }
    },
     // 삭제 (선택 없으면 현재 레이어 전체)
  deleteSelected(){
      const lyId = this.selectedLayerId;
      const feats = this.select.getFeatures().getArray();
      if (!feats.length){
        if (lyId && this.vectorSources[lyId]){ this.vectorSources[lyId].clear(); }
        return;
      }
      feats.forEach(f=>{
        // 노드 삭제 시, 관련 링크도 삭제
        if (f.getGeometry().getType()==='Point'){
          const fid = f.getId();
          this.linkSource.getFeatures().slice().forEach(lf=>{
            if (lf.get('fromId')===fid || lf.get('toId')===fid) this.linkSource.removeFeature(lf);
          });
        }
        const lid = f.get('layerId');
        (lid ? this.vectorSources[lid] : this.linkSource).removeFeature(f);
      });
      this.select.getFeatures().clear();
      this.pushUndo({ type:'delete' });
    },
    refreshAllLinks(){
      this.linkSource.getFeatures().forEach(f=>{
        const fromId = f.get('fromId'), toId = f.get('toId');
        if (!fromId || !toId) return;
        const a = this.findNodeFeatureById(fromId);
        const b = this.findNodeFeatureById(toId);
        if (!a || !b) return;
        f.getGeometry().setCoordinates([a.getGeometry().getCoordinates(), b.getGeometry().getCoordinates()]);
      });
    },
    findNodeFeatureById(id){
      if (!id) return null;              
      let found = null;
      for (const ly of this.layers){
        const src = this.vectorSources?.[ly.id];
        if (!src) continue;
        const f = src.getFeatureById(id);
        if (f && f.getGeometry()?.getType() === 'Point'){ found = f; break; }
      }
      return found;
    },
    /* ───────────── 키보드 ───────────── */
    ensureValidSelection(){
      if (this.selectedId) {
        if (this.nodeById(this.selectedId)) return true;
        if (this.paths.find(p => p.id === this.selectedId)) return true;
      }
      this.selectedId = this.nodes[0]?.id || this.paths[0]?.id || null;
      return !!this.selectedId;
    },
    onKeyDown(e){
      // Undo/Redo
      const isUndo = (e.ctrlKey||e.metaKey) && !e.shiftKey && e.key.toLowerCase()==='z';
      const isRedo = (e.ctrlKey||e.metaKey) && ((e.shiftKey && e.key.toLowerCase()==='z') || e.key.toLowerCase()==='y');
      if (isUndo){ e.preventDefault(); this.undoHistory(); return; }
      if (isRedo){ e.preventDefault(); this.redoHistory(); return; }

      if (this.drawPathMode){
        if (e.key==='Enter'){ e.preventDefault(); this.finishDrawingPath(); return; }
        if (e.key==='Escape'){ e.preventDefault(); this.cancelDrawingPath(); return; }
      }

      if (e.key==='Delete'){ e.preventDefault(); this.deleteSelected(); return; }

      const isF2 = (e.key === 'F2' || e.code === 'F2' || e.keyCode === 113);
      if (isF2){
        const feat = this.select.getFeatures().item(0);
        if (!feat) return;
        const kind = (feat.getGeometry().getType()==='Point') ? 'node' : 'path';
        this.beginEditLabel(kind, feat);
      }
      if (e.key === 'Alt') {
        this.translate && this.translate.setActive(false);
        this.modify && this.modify.setActive(true);
      }
    },
    onKeyUp(e){
      if (e.key === 'Alt') {
        this.translate && this.translate.setActive(true);
      }
    },

    undoDrawingPathStep(){
      if (this.draw){ try{ this.draw.removeLastPoint(); }catch(_){} }
    },
    cancelDrawingPath(){
      if (!this.map) return;
      if (this.draw){ try{ this.draw.abortDrawing(); }catch(_){} }
      // 편집 인터랙션 복구
      this.translate && this.translate.setActive(true);
      this.modify    && this.modify.setActive(true);
      // 드로우 제거
      if (this.draw){ this.map.removeInteraction(this.draw); this.draw=null; }
      this.drawPathMode=false;
      // 라벨 핸들 다시 생성/배치
      this.refreshLabelHandles();
    },

    /* ───────────── 지도 줌/맞춤 ───────────── */
    zoomMap(delta){
      const v = this.map.getView();
      v.setZoom(v.getZoom() + delta);
    },
    fitToContent(){
      if (!this.map) return;
      const ex = ol.extent.createEmpty();

      this.layers.forEach(ly=>{
        const src = this.vectorSources?.[ly.id];
        if (!src) return;
        src.getFeatures().forEach(f=> ol.extent.extend(ex, f.getGeometry().getExtent()));
      });
      this.linkSource?.getFeatures().forEach(f=> ol.extent.extend(ex, f.getGeometry().getExtent()));

      if (ol.extent.isEmpty(ex)) {
        this.view.setCenter(ol.proj.fromLonLat([127.0, 37.5]));
        this.view.setZoom(7);
        return;
      }
      this.view.fit(ex, { padding:[40,40,40,40], maxZoom:18, size:this.map.getSize() });
    },

    /* ───────────── PNG로 내보내기 ───────────── */
    async exportPNG(){
      try{
        const canvas = await this.exportMapAndOverlay();
        const a=document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download='diagram_map.png';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      }catch(err){
        console.warn('지도 합성 실패, 오버레이만 저장으로 대체:', err);
        // fallback: 오버레이만
        const svgEl=this.$refs.svg, rect=svgEl.getBoundingClientRect();
        const clone=svgEl.cloneNode(true); clone.setAttribute('width',rect.width); clone.setAttribute('height',rect.height);
        const svgData=new XMLSerializer().serializeToString(clone);
        const url=URL.createObjectURL(new Blob([svgData],{type:'image/svg+xml;charset=utf-8'}));
        const img=new Image();
        img.onload=()=>{
          const canvas=document.createElement('canvas'); canvas.width=rect.width; canvas.height=rect.height;
          const ctx=canvas.getContext('2d'); ctx.drawImage(img,0,0); URL.revokeObjectURL(url);
          const a=document.createElement('a'); a.href=canvas.toDataURL('image/png'); a.download='diagram_overlay.png';
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
        }; img.src=url;
      }
    },
    async exportMapAndOverlay(){
      const dpr = window.devicePixelRatio || 1;
      const size = this.map.getSize(); // [w,h]
      const w = size[0], h = size[1];

      const out = document.createElement('canvas');
      out.width = Math.round(w * dpr);
      out.height = Math.round(h * dpr);
      const ctx = out.getContext('2d');

      // 1) 지도 캔버스들 합성(로컬 타일이면 CORS OK)
      const canvases = this.$refs.map.querySelectorAll('.ol-layer canvas');
      canvases.forEach(c => {
        const opacity = Number(c.style.opacity || c.parentNode.style.opacity || 1);
        if (opacity === 0) return;
        ctx.globalAlpha = opacity;
        // 캔버스 자체가 DPR 스케일로 그려져 있으므로 그대로 그리기
        // (OpenLayers가 transform 써서 배치하는 경우가 있어 완벽 합성은 타일 출처에 따라 제한될 수 있음)
        ctx.drawImage(c, 0, 0);
      });
      ctx.globalAlpha = 1;

      // 2) SVG 오버레이 합치기
      const svgEl=this.$refs.svg;
      const svgData=new XMLSerializer().serializeToString(svgEl);
      const url=URL.createObjectURL(new Blob([svgData],{type:'image/svg+xml;charset=utf-8'}));
      const img=await new Promise((resolve,reject)=>{ const im=new Image(); im.onload=()=>resolve(im); im.onerror=reject; im.src=url; });
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);

      return out;
    },
    // PNG 저장(맵 레이어 캔버스 합성)
    async exportPNG(){
      const dpr = window.devicePixelRatio || 1;
      const size = this.map.getSize(); const w=size[0], h=size[1];
      const out = document.createElement('canvas'); out.width=w*dpr; out.height=h*dpr;
      const ctx = out.getContext('2d'); ctx.scale(dpr,dpr);

      // OL 레이어 캔버스 누적
      Array.from(this.$refs.map.querySelectorAll('.ol-layer canvas')).forEach(c=>{
        const op = Number(c.style.opacity || c.parentNode.style.opacity || 1);
        if (op === 0) return;
        ctx.globalAlpha = op;
        ctx.drawImage(c, 0, 0);
      });
      ctx.globalAlpha = 1;

      const a=document.createElement('a');
      a.href = out.toDataURL('image/png');
      a.download='diagram_map.png';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    },
    /* ───────────── SHP로 내보내기 / 불러오기 ───────────── */
    // SHP 저장
    exportSHP(){
      const pointFeatures = [];
      const lineFeatures  = [];

      this.layers.forEach(ly=>{
        const src = this.vectorSources[ly.id];
        src.getFeatures().forEach(f=>{
          const g = f.getGeometry();
          if (g.getType()==='Point'){
            const c = g.getCoordinates();
            pointFeatures.push({
              type:'Feature',
              geometry:{ type:'Point', coordinates:c },
              properties:{ id:f.getId(), layerId:ly.id, type:f.get('type'), w:f.get('w'), h:f.get('h'), label:f.get('label')||'', hollow: !!f.get('hollow') }
            });
          } else if (g.getType()==='LineString'){
            lineFeatures.push({
              type:'Feature',
              geometry:{ type:'LineString', coordinates:g.getCoordinates() },
              properties:{ id:f.getId(), layerId:ly.id, label:f.get('label')||'', kind:'path' }
            });
          }
        });
      });
      this.linkSource.getFeatures().forEach(f=>{
        const g = f.getGeometry();
        if (g.getType()==='LineString'){
          lineFeatures.push({
            type:'Feature',
            geometry:{ type:'LineString', coordinates:g.getCoordinates() },
            properties:{ id:f.getId(), layerId:f.get('layerId'), from:f.get('fromId'), to:f.get('toId'), kind:'link' }
          });
        }
      });

      const pointsGeoJSON = { type:'FeatureCollection', name:'nodes', crs:{ type:'name', properties:{ name:'EPSG:3857' } }, features: pointFeatures };
      const linesGeoJSON  = { type:'FeatureCollection', name:'lines', crs:{ type:'name', properties:{ name:'EPSG:3857' } }, features: lineFeatures };

      window.ShapefileAPI.exportEditedShapefile({ pointsGeoJSON, linesGeoJSON })
        .catch(err => alert('SHP 저장 오류: '+(err?.message||err)));
    },

    // SHP 불러오기
    async importSHP(){
      try{
        const res = await window.ShapefileAPI.loadShapefileZip();
        if (!res?.ok) return;

        // 초기화
        this.layers.forEach(ly=> this.vectorSources[ly.id].clear());
        this.linkSource.clear();

        const sizeMap = { rect:[88,44], tri:[96,52], circle:[36,36], diamond:[44,44], star:[32,32], text:[120,24] };

        (res.nodesGeoJSON?.features||[]).forEach(ft=>{
          if (ft.geometry?.type!=='Point') return;
          const p=ft.properties||{};
          const [x,y]=ft.geometry.coordinates;
          const f=new ol.Feature(new ol.geom.Point([x,y]));
          if (p.id) f.setId(p.id);
          const type=p.type||'rect'; const [w,h]=sizeMap[type]||[88,44];
          const lyId = this.layers.find(l=>l.id===p.layerId)?.id || this.selectedLayerId;
          f.setProperties({ layerId: lyId, type, w, h, hollow: !!p.hollow, label:p.label||'' });
          this.vectorSources[lyId].addFeature(f);
        });

        (res.linesGeoJSON?.features||[]).forEach(ft=>{
          if (ft.geometry?.type!=='LineString') return;
          const p=ft.properties||{};
          const coords=ft.geometry.coordinates;
          const lyId=this.layers.find(l=>l.id===p.layerId)?.id || this.selectedLayerId;
          if (p.kind==='link' && p.from && p.to){
            const f=new ol.Feature(new ol.geom.LineString(coords));
            if (p.id) f.setId(p.id);
            f.setProperties({ layerId: lyId, fromId:p.from, toId:p.to });
            this.linkSource.addFeature(f);
          } else {
            const f=new ol.Feature(new ol.geom.LineString(coords));
            if (p.id) f.setId(p.id);
            f.setProperties({ layerId: lyId, label:p.label||'' });
            this.vectorSources[lyId].addFeature(f);
          }
        });

        this.refreshAllLinks();
        this.pushUndo({ type:'import' });
        alert('SHP 불러오기 완료');
      }catch(e){
        console.error(e); alert('SHP 불러오기 오류: '+(e?.message||e));
      }
    },
  },
};
