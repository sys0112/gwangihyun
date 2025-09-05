// /static/js/pages/data/data_view.js
// 좌: 지도 / 우: 그리드(1개). 기간+인자명으로 조회 → 그리드 피벗, 맵 연동.
// 성능개선: SHP 지연 로딩 + 스타일 캐시 + 값 텍스트 제거(툴팁 제공).

const SGG_SHAPE_DIR  = 'files';      // 필요시 절대경로
const SGG_SHAPE_BASE = 'N3A_G0100000';

// === 성능 옵션 ===
const PERF = {
  // 폴리곤 위 숫자 라벨(값) 표시 여부 — 끄면 가장 큰 체감 개선
  SHOW_LABELS: false,
  // 라벨을 켠다면, 이 줌 이상에서만 표시
  LABEL_MIN_ZOOM: 9,
  // 포인터무브(tooltip) 처리 간격 (ms) — 히트테스트 비용 감소
  POINTERMOVE_THROTTLE_MS: 50,
  // 도형 단순화 허용 오차(미터 계열 투영에서 m 단위; 5179/5186/3857에 적합)
  SIMPLIFY_TOL_M: 120,
  // Vector 레이어를 캔버스 1장으로 그리기(빠름, 상호작용 약간 제한)
  RENDER_MODE_IMAGE: true
};

function supPrefixFromSupCd(sup_cd){
  switch (String(sup_cd || '').trim()) {
    case 'SUP001': return '생_';
    case 'SUP002': return '공_';
    case 'SUP003': return '농_';
    default:       return '';
  }
}

function extractSggCodeFromProps(props){
  const keys=['BJCD','bjcd','SIG_CD','sig_cd','SGG_CD','sgg_cd','ADM_CD','adm_cd'];
  for(const k of keys){ if(props?.[k]!=null) return String(props[k]).trim(); }
  return null;
}
function extractSggNameFromProps(props){
  const keys=['SIG_KOR_NM','SIG_ENG_NM','SGG_NM','sgg_nm','ADM_NM','adm_nm','NAME','name'];
  for (const k of keys) {
    if (props?.[k] != null) return String(props[k]).trim();
  }
  return null;
}
// === (추가) 한국 좌표계 정의 & 등록 ===
const KOREA_PROJ_DEFS = {
  // Korea 2000 / Unified CS
  'EPSG:5179': '+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +x_0=1000000 +y_0=2000000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs',
  // Korea 2000 / Central Belt 2010
  'EPSG:5186': '+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs',
  // Korean 1985 / Modified Central Belt (Bessel)
  'EPSG:5174': '+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel +towgs84=-146.43,507.89,681.46,0,0,0,0 +units=m +no_defs +type=crs',
  // (예비) Korean 1985 다른 대역
  'EPSG:2097': '+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9999 +x_0=200000 +y_0=500000 +ellps=bessel +towgs84=-146.43,507.89,681.46,0,0,0,0 +units=m +no_defs +type=crs',
};
function ensureProj(code){
  try{
    if(!window.proj4 || !ol?.proj?.proj4) return;   // proj4 미로드시에도 에러 없이 통과
    if(!ol.proj.get(code)){
      const def = KOREA_PROJ_DEFS[code];
      if(def){
        proj4.defs(code, def);
        ol.proj.proj4.register(proj4);
      }
    }
  }catch(e){ console.warn('proj register fail:', e); }
}

function guessDataProjFromPrj(prj){
  if(!prj) return 'EPSG:4326';
  const s = prj.toUpperCase();

  // 흔한 표기 우선
  if(s.includes('WEB MERCATOR') || s.includes('3857') || s.includes('MERCATOR_AUXILIARY_SPHERE')) return 'EPSG:3857';
  if(s.includes('WGS_84') || s.includes('GCS_WGS_1984')) return 'EPSG:4326';

  // Korea 2000 (GRS80)
  if(s.includes('KOREA 2000') || s.includes('GRS 80') || s.includes('GRS80')){
    if(s.includes('CENTRAL') || s.includes('127')) return 'EPSG:5186'; // Central Belt 2010
    return 'EPSG:5179'; // Unified CS
  }

  // Korean 1985 / Bessel
  if(s.includes('BESSEL') || s.includes('KOREAN 1985') || s.includes('TOKYO')){
    return 'EPSG:5174';
  }

  // 못 맞추면 한국 TM로 가정
  return 'EPSG:5179';
}

window.DataViewComp={
  name:'DataViewComp',
  template:`
  <div class="d-flex flex-column" style="flex:1;min-height:0;">
    <div class="border rounded p-3 bg-light mb-2">
      <div class="row g-2 align-items-end">
        <div class="col-12 col-md-3">
          <label class="form-label">기간(From)</label>
          <input type="number" class="form-control form-control-sm" v-model.number="fromYear" placeholder="예:2015">
        </div>
        <div class="col-12 col-md-3">
          <label class="form-label">기간(To)</label>
          <input type="number" class="form-control form-control-sm" v-model.number="toYear" placeholder="예:2025">
        </div>
        <div class="col-12 col-md-4">
          <label class="form-label">인자명</label>
          <select class="form-select form-select-sm" v-model="paramId">
            <option value="">인자명 선택</option>
            <option v-for="p in paramOptions" :key="p.arg_id" :value="p.arg_id">{{ p.arg_nm }}</option>
          </select>
        </div>
        <div class="col-12 col-md-2 d-grid">
          <button class="btn btn-primary btn-sm" @click="doSearch">조회</button>
        </div>
      </div>
    </div>

    <div class="d-flex gap-2" style="flex:1;min-height:0;">
      <div class="border rounded d-flex flex-column" style="flex:0 0 70%;min-width:0;position:relative;">
        <div class="p-2 bg-secondary text-white fw-bold d-flex justify-content-between">
          <span>📍 지도</span>
          <small class="opacity-75">표시 연도: <b>{{ displayedYear || '-' }}</b></small>
        </div>
        <div id="map-view-tab" style="flex:1;min-height:200px;position:relative;"></div>
        <!-- 툴팁 -->
        <div v-show="tooltip.show" :style="tooltipStyle" class="shadow-sm"
             style="position:absolute;pointer-events:none;background:#fff;border:1px solid #ccc;border-radius:6px;padding:6px 8px;font-size:12px;line-height:1.2;">
          <div><b>{{ tooltip.name || tooltip.code }}</b></div>
          <div v-if="tooltip.value!=null">값: {{ tooltip.value }}</div>
          <div v-else class="text-muted">값 없음</div>
        </div>
      </div>

      <div class="d-flex flex-column" style="flex:0 0 30%;min-width:300px;min-height:0;">
        <div class="border rounded d-flex flex-column" style="flex:1;min-height:0;">
          <div class="p-2 bg-secondary text-white fw-bold">📋 데이터 그리드</div>
          <div id="grid-view-tab" style="flex:1;min-height:200px;"></div>
        </div>
      </div>
    </div>
  </div>
  `,
  data(){
    const y=new Date().getFullYear();
    return{
      fromYear:y-5, toYear:y, paramId:'', paramOptions:[],
      sggNameMap:{},

      table:null,
      map:null, sggLayer:null, sggSource:null,
      sggLoadPromise:null, sggReady:false,

      years:[],
      yearValueMap:{}, // { '2011': { sgg_cd: val } }
      displayedYear:null,
      legend:null,

      valSource: null,
      valLayer: null,

      hitSource: null,
      hitLayer:  null,

      // 툴팁
      tooltip:{ show:false, x:0, y:0, code:null, name:null, value:null },
    };
  },
  computed:{
    tooltipStyle(){ return { left: (this.tooltip.x+12)+'px', top:(this.tooltip.y+12)+'px' }; }
  },
  async mounted(){
    try{ this.paramOptions = await (window.DB?.getArgs({limit:999}) || []);}catch{}
    await this.buildSggNameMapFromDB(); // 헤더 한글용

    // 맵만 가볍게 구성(빈 레이어). SHP는 나중에 로드!
    this.initMap();
    this.initTable();
  },
  beforeUnmount(){
    try{ this.map?.setTarget(null);}catch{}
    try{ this.table?.destroy();}catch{}
    this.map=this.table=this.sggLayer=this.sggSource=null;
  },
  methods:{
    async buildSggNameMapFromDB(){
      try{
        const list = await window.DB?.getSggList?.();
        if(Array.isArray(list)){
          const m={};
          for(const it of list){
            const code=String(it.bjcd || it.SGG_CD || it.sig_cd || it.SIG_CD || '').trim();
            const name=String(it.name || it.sgg_nm || it.SIG_KOR_NM || '').trim();
            if(code) m[code]=name||code;
          }
          if(Object.keys(m).length) this.sggNameMap=m;
        }
      }catch{}
    },

    initMap(){
      if(this.map) return;
      this.map = new ol.Map({
        target:'map-view-tab',
        layers:[ new ol.layer.Tile({ source:new ol.source.OSM() }) ],
        view:new ol.View({ center: ol.proj.fromLonLat([127.5,36.5]), zoom:7 })
      });

      // 빈 벡터 레이어(스타일은 renderMapForYear에서 설정)
      this.sggSource = new ol.source.Vector({ features:[] });
      // this.sggLayer  = new ol.layer.Vector({ source:this.sggSource, declutter:true });
      this.sggLayer  = new ol.layer.Vector({
        source: this.sggSource,
        declutter: false,
        renderMode: PERF.RENDER_MODE_IMAGE ? 'image' : 'vector',
        updateWhileAnimating: false,
        updateWhileInteracting: false
      });
      this.sggLayer.setZIndex(10);
      this.map.addLayer(this.sggLayer);

      // 포인터 무브 툴팁
      // this.map.on('pointermove', (evt)=>{
      //   if(!this.displayedYear || !this.sggReady){ this.tooltip.show=false; return; }
      //   const pixel = evt.pixel;
      //   const feat = this.map.forEachFeatureAtPixel(pixel, f=>f,{ layerFilter:l=>l===this.sggLayer });
      //   if(!feat){ this.tooltip.show=false; return; }
      //   const props = feat.getProperties?.()||{};
      //   const code  = extractSggCodeFromProps(props);
      //   const name  = this.sggNameMap[code] || extractSggNameFromProps(props) || code;
      //   const val   = this.yearValueMap[this.displayedYear]?.[code] ?? this.findPrefixMatch(this.displayedYear, code);
      //   this.tooltip = { show:true, x:evt.originalEvent.offsetX, y:evt.originalEvent.offsetY, code, name, value: val };
      // });
      // pointermove 쓰로틀
      let _pmLast = 0;
      this.map.on('pointermove', (evt)=>{
        const now = performance.now();
        if (now - _pmLast < PERF.POINTERMOVE_THROTTLE_MS) return;
        _pmLast = now;

        if(!this.displayedYear || !this.sggReady){ this.tooltip.show=false; return; }
        const feat = this.map.forEachFeatureAtPixel(evt.pixel, f=>f,{ layerFilter:l=>l===this.sggLayer });
        if(!feat){ this.tooltip.show=false; return; }
        const props = feat.getProperties?.()||{};
        const code  = extractSggCodeFromProps(props);
        const name  = this.sggNameMap[code] || extractSggNameFromProps(props) || code;
        const val   = this.yearValueMap[this.displayedYear]?.[code] ?? this.findPrefixMatch(this.displayedYear, code);
        this.tooltip = { show:true, x:evt.originalEvent.offsetX, y:evt.originalEvent.offsetY, code, name, value: val };
      });
      this.map.getTargetElement().addEventListener('mouseleave',()=>{ this.tooltip.show=false; });

      this.valSource = new ol.source.Vector();
      this.valLayer  = new ol.layer.Vector({ source: this.valSource, declutter: true });
      this.valLayer.setZIndex(1200);        // sggLayer(1000)보다 위
      this.map.addLayer(this.valLayer);

      this.hitSource = new ol.source.Vector();
      this.hitLayer  = new ol.layer.Vector({ source:this.hitSource, declutter:true });
      this.hitLayer.setZIndex(1500);   // sggLayer, valLayer 보다 위에
      this.map.addLayer(this.hitLayer);
    },

    // SHP는 첫 조회 때 백그라운드 로드 → 끝나면 sggReady=true
    loadSggAsync(){
      if(this.sggReady) return this.sggLoadPromise;
      if(!this.sggLoadPromise){
        this.sggLoadPromise = (async()=>{
          // ★ dataProj(백엔드가 내려줄 수도 있음)도 함께 받도록 구조분해
          const { ok, fc, prjText, dataProj } = await window.ShapefileAPI.readShpDir(SGG_SHAPE_DIR, SGG_SHAPE_BASE);
          if(!ok) throw new Error('시군구 SHP 로드 실패');

          // 1) PRJ → EPSG 우선 결정(백엔드 제공 값 우선, 없으면 프런트 추정)
          let epsg = dataProj || guessDataProjFromPrj(prjText);

          // 2) 좌표값 힌트로 보정: EPSG:4326로 나왔는데 좌표가 '미터'처럼 크면 한국 TM로 보정
          try{
            const any = fc?.features?.[0]?.geometry?.coordinates;
            const findNum=(a)=>Array.isArray(a)?findNum(a[0]):(typeof a==='number'?a:null);
            const v = findNum(any);
            if(epsg==='EPSG:4326' && Number.isFinite(v) && Math.abs(v)>1000){
              epsg = 'EPSG:5179';
              console.warn('[DBG] data projection auto-corrected to', epsg);
            }
          }catch{}

          // 3) proj4 등록(필요 시)
          ensureProj(epsg);

          // 4) OpenLayers 변환 읽기
          const feats = new ol.format.GeoJSON().readFeatures(fc,{
            dataProjection: epsg,
            featureProjection: this.map.getView().getProjection()
          });
          try{
            const tol = PERF.SIMPLIFY_TOL_M; // 5179/5186/3857(미터)에서 m 단위
            for (const f of feats) {
              const g = f.getGeometry?.();
              if (!g) continue;
              const simp = g.simplify(tol);
              if (simp) f.setGeometry(simp);
            }
          }catch(e){ console.warn('simplify failed', e); }
          // 1) 같은 피처 재추가 에러 방지
          this.sggSource.clear();

          // 2) 레이어 스타일을 null로 (피처별 setStyle이 우선 적용되도록)
          this.sggLayer.setStyle(null);

          this.sggSource.addFeatures(feats);

          // 4) 상태 플래그
          this.sggReady = true;

          // 5) 첫 렌더(최저 연도로 표출)
          if (this.years && this.years.length > 0) {
            const firstYear = String(this.years[0]);
            this.renderMapForYear(firstYear);
          }

          // (디버그) 어떤 타입/투영으로 읽혔는지 확인
          console.log('[DBG] geom types:', Array.from(new Set(feats.map(f=>f.getGeometry()?.getType()))));
          // 이름맵 보강
          for(const f of feats){
            const props=f.getProperties?.()||{};
            const code = extractSggCodeFromProps(props);
            const nm   = extractSggNameFromProps(props);
            if(code && nm && !this.sggNameMap[code]) this.sggNameMap[code]=nm;
          }
          console.log('[DBG] geom types:', 
            Array.from(new Set(feats.map(f => f.getGeometry()?.getType()))));
          
          const sampleFeatCodes = feats.slice(0, 10).map(f => {
            const p = f.getProperties?.() || {};
            return extractSggCodeFromProps(p);
          });
          console.log('[DBG] features:', feats.length);
          console.log('[DBG] sample feature codes:', sampleFeatCodes);
          try{
            const ext=this.sggSource.getExtent(); if(ext) this.map.getView().fit(ext,{duration:250});
          }catch{}
          this.sggReady=true;
        })().catch(err=>{ console.error(err); this.sggReady=false; });
      }
      return this.sggLoadPromise;
    },

    initTable(){
      if(this.table) return;
      this.table = new Tabulator("#grid-view-tab",{
        layout:"fitDataTable",
        height:"100%",
        virtualDomHoz: true,   
        columnDefaults: { minWidth: 120 },
        placeholder:"기간과 인자명을 선택하고 조회하세요.",
        columns:[ {title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true} ],
        data:[]
      });

      // Tabulator 콜백 (e, cell)
      this.table.on('cellClick',(e,cell)=>{
        if(cell?.getField?.()==='Year') this.renderMapForYear(String(cell.getValue()));
      });
      this.table.on('rowClick',(_e,row)=>{
        const d=row.getData(); if(d?.Year!=null) this.renderMapForYear(String(d.Year));
      });
    },

    makeYears(a,b){
      const s=Math.min(+a,+b), e=Math.max(+a,+b);
      if(!Number.isFinite(s)||!Number.isFinite(e)) return [];
      const out=[]; for(let y=s;y<=e;y++) out.push(y); return out;
    },

    async doSearch(){
      if(!this.paramId){ ModalManager?.alertModal?.show?.("필수 값","인자명을 선택하세요."); return; }
      this.years = this.makeYears(this.fromYear, this.toYear);
      if(!this.years.length){ ModalManager?.alertModal?.show?.("필수 값","기간(연도)을 확인하세요."); return; }

      try{
        // 1) 분석값 조회 (인자+기간, SUP 전체)
        const rows = await window.DB.getValues({
          arg_id:   Number(this.paramId),
          fromYear: String(this.fromYear),
          toYear:   String(this.toYear),
        });

        // 2) 안전 변환 (sup_cd를 그대로 보존)
        const safe = (rows||[]).map(r=>({
          period: String(r.period),
          sgg:    String(r.sgg_cd),
          sup:    String(r.sup_cd || ''),     // ← 그대로
          val:    Number(r.val)
        }));

        // 3) 컬럼 후보(SGG) 수집
        const sggs = Array.from(new Set(safe.map(r=>r.sgg))).sort();

        // 4) (연도,SGG)별로 셀 값 선택 + 선택된 sup_cd도 보존
        const prio = { SUP002:3, SUP001:2, SUP003:1 }; // 공 > 생 > 농
        const pick = new Map();                         // key: `${y}|${s}` -> {v,p,sup,sgg}
        const key  = (y,s)=>`${y}|${s}`;

        for(const r of safe){
          const k  = key(r.period, r.sgg);
          const p  = prio[r.sup] || 0;
          const cur= pick.get(k);
          if(!cur || p > cur.p){
            pick.set(k, { v:r.val, p, sup:r.sup, sgg:r.sgg }); // ← sup, sgg 보존
          }
        }

        // 5) 그리드 헤더 접두어 결정: 각 SGG에서 실제로 표시될 셀들의 sup_cd 다수결(동률시 공>생>농)
        const supCountBySgg = new Map(); // sgg -> {SUP001:n, SUP002:n, SUP003:n}
        for(const {sup, sgg} of pick.values()){
          if(!sup) continue;
          let b = supCountBySgg.get(sgg);
          if(!b){ b = {}; supCountBySgg.set(sgg, b); }
          b[sup] = (b[sup] || 0) + 1;
        }
        const chosenSupBySgg = {};
        for(const sgg of sggs){
          const cnt = supCountBySgg.get(sgg) || {};
          let best = 'SUP002', bestCnt = -1;            // 동률이면 공 우선
          for(const s of ['SUP002','SUP001','SUP003']){
            const c = cnt[s] || 0;
            if(c > bestCnt){ bestCnt = c; best = s; }
          }
          chosenSupBySgg[sgg] = best;                   // 이 SGG 컬럼의 접두어 sup_cd
        }

        // 6) 컬럼 정의 (헤더에 접두어 붙임)
        const columns = [
          { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
          ...sggs.map(code=>({
            title: supPrefixFromSupCd(chosenSupBySgg[code]) + (this.sggNameMap[code] || code),
            field: `SGG_${code}`,
            headerHozAlign:"center",
            hozAlign:"right"
          }))
        ];
        this.table.setColumns(columns);

        // 7) 데이터 행 생성
        const data = this.years.map(y=>{
          const row = { Year: y };
          for(const s of sggs){
            const hit = pick.get(key(String(y), s));
            if(hit) row[`SGG_${s}`] = hit.v;
          }
          return row;
        });
        this.table.setData(data);
        this.$nextTick(() => this.table.redraw(true));
        // 8) 맵 캐시
        this.yearValueMap = {};
        for(const y of this.years.map(String)){
          const dict = {};
          for(const s of sggs){
            const hit = pick.get(`${y}|${s}`);
            if(hit) dict[s] = hit.v;
          }
          this.yearValueMap[y] = dict;
        }

        // 9) SHP 로드 후 첫 연도 렌더
        this.loadSggAsync().then(()=>{ this.renderMapForYear(String(this.years[0])); });

        // (참고) 이전에 있던 joinMap 디버그(console.table(matchedList))는 여기 scope에 없으니 삭제하세요.
      }catch(e){
        console.error(e);
        ModalManager?.dangerModal?.show?.("조회 실패", e?.message || "조회 중 오류가 발생했습니다.");
      }
    },

    // 5↔10자리 코드 혼용 보조
    findPrefixMatch(y, code){
      if(!code) return undefined;
      const dict=this.yearValueMap[y]||{};
      const keys=Object.keys(dict);
      const c=String(code);
      if(c.length===5){
        const k=keys.find(k=>k.length>=5 && k.slice(0,5)===c);
        return k!=null ? dict[k] : undefined;
      }else if(c.length>=10){
        const k=keys.find(k=>k.length===5 && c.slice(0,5)===k);
        return k!=null ? dict[k] : undefined;
      }
      return undefined;
    },

    // ── 지도 렌더(경량화) ──
    renderMapForYear(yearStr){
      if (!this.sggLayer || !this.sggSource) return;
      if (!this.sggReady){ this.displayedYear = yearStr; return; }

      this.displayedYear = yearStr;

      // 레이어 스타일은 비워두고(피처별 setStyle 사용)
      this.sggLayer.setStyle(null);

      // 1) 해당 연도 dict
      const dict = this.yearValueMap?.[yearStr] || {};

      // 2) min/max 계산 (값이 없으면 0~1로 가짜 범위)
      const vals = Object.values(dict).map(Number).filter(v => Number.isFinite(v));
      const min = vals.length ? Math.min(...vals) : 0;
      const max = vals.length ? Math.max(...vals) : 1;
      this.legend = {min, max};

      // 3) 스타일 준비
      const noValStyle = new ol.style.Style({
        fill:   new ol.style.Fill({ color:'rgba(220,220,220,0.35)' }),
        stroke: new ol.style.Stroke({ color:'#4e86af', width:1 })
      });
      const labelStyle = (txt)=> new ol.style.Style({
        text: new ol.style.Text({
          text: txt,
          font: '12px sans-serif',
          fill:   new ol.style.Fill({ color:'#0b3d91' }),
          stroke: new ol.style.Stroke({ color:'rgba(255,255,255,0.95)', width:3 }),
          overflow: true
        })
      });
      const makeFill = (bin)=>{
        // 파랑 계열 5단 그라데이션
        const stops = [[245,250,255],[201,225,255],[131,191,255],[62,141,247],[22,94,207]];
        const t = Math.max(0, Math.min(1, bin / 64));
        const i = Math.floor(t * (stops.length-1));
        const a = stops[i], b = stops[i+1] || a;
        const f = (t * (stops.length-1)) - i;
        const lerp = (A,B)=>Math.round(A + (B-A)*f);
        const r=lerp(a[0],b[0]), g=lerp(a[1],b[1]), bl=lerp(a[2],b[2]);
        return new ol.style.Style({
          fill:   new ol.style.Fill({ color:`rgba(${r},${g},${bl},0.85)` }),
          stroke: new ol.style.Stroke({ color:'#2b5b93', width:1 })
        });
      };
      const fmt = (n)=> {
        const v = Number(n);
        if(!Number.isFinite(v)) return '';
        return (Math.abs(v) < 1) ? v.toFixed(3) : v.toFixed(2);
      };

      // 4) 피처별 칠하기
      let matched = 0;
      let extent  = ol.extent.createEmpty();
      const styleCache = new Map(); // bin -> style

      this.sggSource.getFeatures().forEach(f => {
        const p = f.getProperties?.() || {};
        const code = extractSggCodeFromProps(p);
        const val  = (code != null) ? dict[code] : undefined;

        if (val == null) {
          // f.setStyle(noValStyle);
          f.setStyle(new ol.style.Style({}));
          return;
        }

        matched++;
        const geom = f.getGeometry?.();
        if (geom) ol.extent.extend(extent, geom.getExtent());

        // 상한/하한 동일할 때(모두 1 등) 단색
        if (max === min) {
          // f.setStyle([ makeFill(1), labelStyle(fmt(val)) ]);
          const styles = [ st ];
          if (PERF.SHOW_LABELS && this.map.getView().getZoom() >= PERF.LABEL_MIN_ZOOM) {
            styles.push(labelStyle(fmt(val)));
          }
          f.setStyle(styles);
          return;
        }

        const t   = Math.max(0, Math.min(1, (val - min) / (max - min)));
        const bin = Math.round(t * 64);
        let st = styleCache.get(bin);
        if (!st){ st = makeFill(bin); styleCache.set(bin, st); }

        // f.setStyle([ st, labelStyle(fmt(val)) ]);
        const styles = [ st ];
        if (PERF.SHOW_LABELS && this.map.getView().getZoom() >= PERF.LABEL_MIN_ZOOM) {
          styles.push(labelStyle(fmt(val)));
        }
        f.setStyle(styles);
      });

      // 5) 값 있는 구역으로 뷰 맞추기 + 레이어 갱신
      if (matched > 0 && !ol.extent.isEmpty(extent)) {
        this.sggLayer.setZIndex(1000);
        this.map.getView().fit(extent, { duration: 250, padding:[20,20,20,20], maxZoom: 11 });
      }
      this.sggLayer.changed();
      this.map.renderSync();

      console.log('[DBG] join matched features:', matched, '/', this.sggSource.getFeatures().length, 'min/max:', this.legend);
    },
  }
};
