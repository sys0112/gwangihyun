
// /static/js/pages/result/result.js
// 결과 조회 탭: 기간 + 수요처 + 대안 → (연도 × 시군구) 피벗 그리드 + 차트 + 메타(표준화/가중치)
(function(){
  function supPrefixFromSupCd(sup_cd){
    switch (String(sup_cd || '').trim()) {
      case 'SUP001': return '생_';
      case 'SUP002': return '공_';
      case 'SUP003': return '농_';
      default:       return '';
    }
  }

  window.ResultPage = {
    name: 'ResultPage',
    template: `
      <div class="d-flex flex-column" style="flex:1;min-height:0;">
        <!-- 검색영역 -->
        <div class="border rounded p-3 bg-light mb-2">
          <div class="row g-2 align-items-end">
            <div class="col-12 col-md-3">
              <label class="form-label">기간(From)</label>
              <input type="number" class="form-control form-control-sm" v-model.number="fromYear" placeholder="예: 2011">
            </div>
            <div class="col-12 col-md-3">
              <label class="form-label">기간(To)</label>
              <input type="number" class="form-control form-control-sm" v-model.number="toYear" placeholder="예: 2025">
            </div>
            <div class="col-12 col-md-3">
              <label class="form-label">수요처</label>
              <select class="form-select form-select-sm" v-model="supCd">
                <option value="">수요처 선택</option>
                <option value="SUP001">생활</option>
                <option value="SUP002">공업</option>
                <option value="SUP003">농업</option>
              </select>
            </div>
            <div class="col-12 col-md-3">
              <label class="form-label">대안(alt)</label>
              <select class="form-select form-select-sm" v-model="altIdx">
                <option value="">대안 선택</option>
                <option v-for="a in altOptions" :key="a.alt_idx" :value="a.alt_idx">{{ a.alt_label || ('대안 ' + a.alt_idx) }}</option>
              </select>
            </div>
          </div>

          <div class="row g-2 mt-1 align-items-end">
            <div class="col-12 col-md-3">
              <label class="form-label">표시값</label>
              <select class="form-select form-select-sm" v-model="valueType">
                <option value="norm">정규화값 (Z-score/Rescaling)</option>
                <option value="wt">가중치 적용값 (weight × 값)</option>
                <option value="pct">퍼센트표시값</option>
              </select>
            </div>
            <div class="col-12 col-md-3 d-grid">
              <button class="btn btn-primary btn-sm" @click="doSearch">조회</button>
            </div>
          </div>
        </div>

        <!-- 메타 -->
        <div class="border rounded p-2 mb-2">
          <div class="d-flex flex-wrap gap-3 align-items-center">
            <div><span class="badge text-bg-secondary me-1">Transform</span><b>{{ meta.transform || '-' }}</b></div>
            <div><span class="badge text-bg-secondary me-1">Weight</span>
              <b v-if="meta.weight_scheme==='equal'">equal(동일가중치)</b>
              <b v-else-if="meta.weight_scheme==='custom'">custom(사용자정의)</b>
              <b v-else>-</b>
            </div>
            <div v-if="meta.wt_method"><span class="badge text-bg-secondary me-1">Method</span><b>{{ meta.wt_method }}</b></div>
            <div class="ms-auto">
              <button class="btn btn-outline-secondary btn-sm" @click="showWeights=!showWeights" :disabled="!weights.length">가중치 보기</button>
            </div>
          </div>
          <div v-if="showWeights && weights.length" class="mt-2">
            <div class="table-responsive" style="max-height:160px;">
              <table class="table table-sm mb-0 align-middle">
                <thead><tr><th style="width:60%;">인자명</th><th class="text-end">가중치(%)</th></tr></thead>
                <tbody>
                  <tr v-for="w in weights" :key="w.arg_id">
                    <td>{{ w.arg_nm }}</td>
                    <td class="text-end">{{ (w.weight*100).toFixed(2) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="d-flex gap-2" style="flex:1;min-height:0;">
          <div class="border rounded d-flex flex-column" style="flex:0 0 70%;min-height:0;">
            <div class="p-2 bg-secondary text-white fw-bold">📋 결과 그리드</div>
            <div id="grid-result" style="flex:1;min-height:200px;"></div>
          </div>
          <div class="border rounded d-flex flex-column" style="flex:0 0 30%;min-width:300px;min-height:0;">
            <div class="p-2 bg-secondary text-white fw-bold d-flex justify-content-between align-items-center">
              <span>📈 차트</span>
              <div class="d-flex align-items-center gap-2">
                <small class="text-light-50 me-2">표시 형식</small>
                <select class="form-select form-select-sm" v-model="chartMode" @change="refreshChart" style="width:auto;">
                  <option value="line">라인(연도 x축)</option>
                  <option value="bar">막대(시군구 x축)</option>
                </select>
              </div>
            </div>
            <div class="p-2">
              <div class="small mb-2">표시 SGG 선택</div>
              <div class="d-flex flex-wrap gap-1" style="max-height:96px; overflow:auto;">
                <label v-for="c in sggChoices" :key="c.field" class="form-check form-check-inline small">
                  <input class="form-check-input" type="checkbox" v-model="selectedFields" :value="c.field" @change="refreshChart">
                  <span class="form-check-label">{{ c.title }}</span>
                </label>
              </div>
            </div>
            <div class="p-2" style="flex:1;">
              <canvas id="chart-result" height="200"></canvas>
            </div>
            <div class="p-2 border-top small">
              <div class="fw-bold mb-1">요약 통계 (선택 SGG)</div>
              <div v-if="stats && Object.keys(stats).length">
                <div v-for="(st, key) in stats" :key="key" class="mb-1">
                  <b>{{ headerByField[key] || key }}</b> :
                  <span class="text-muted">min</span> {{ st.min.toFixed(3) }} ·
                  <span class="text-muted">avg</span> {{ st.avg.toFixed(3) }} ·
                  <span class="text-muted">max</span> {{ st.max.toFixed(3) }} ·
                  <span class="text-muted">σ</span> {{ st.std.toFixed(3) }}
                </div>
              </div>
              <div v-else class="text-muted">선택된 시리즈가 없습니다.</div>
            </div>
          </div>
        </div>
      </div>
    `,
    data(){
      const y = new Date().getFullYear();
      return {
        fromYear: y-5, toYear: y,
        supCd: 'SUP002', // 기본 공업
        altIdx: '',
        altOptions: [],

        valueType: 'norm', // norm | wt | pct

        table: null,
        chart: null,

        // SGG명 맵
        sggNameMap: {},

        // 차트 선택
        sggChoices: [],
        selectedFields: [],
        headerByField: {},

        // 메타/가중치
        meta: { transform: null, weight_scheme: null, wt_method: null },
        weights: [],
        showWeights: false,

        // 데이터
        years: [],
        rows: [], // pivot rows

        stats: {}, // 필드별 통계

        chartMode: 'bar',     // 기본: 묶은 막대
        maxBarYears: 5,       // 막대 모드에서 최근 N개 연도만 표시 (가독성)
      };
    },
    async mounted(){
      try{ await this.buildSggNameMapFromDB(); }catch{}
      try{ await this.loadAltOptions(); }catch{}
      this.initTable();
      this.initChart();
    },
    beforeUnmount(){
      try{ this.table?.destroy(); }catch{}
      try{ this.chart?.destroy(); }catch{}
      this.table = null; this.chart = null;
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

      async loadAltOptions(){
        this.altOptions = [];
        try{
          if(!this.supCd || !this.fromYear || !this.toYear) return;
          const opts = { sup_cd: this.supCd, fromYear: String(this.fromYear), toYear: String(this.toYear) };
          const rows = await (window.DB?.getResultAltList?.(opts) || []);
          this.altOptions = Array.isArray(rows) ? rows : [];
        }catch(e){ console.error(e); }
      },

      initTable(){
        if(this.table) return;
        this.table = new Tabulator("#grid-result", {
          layout: "fitDataTable",
          height: "100%",
          columnDefaults: { minWidth: 120 },
          data: [],
          columns: [{ title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true }],
          placeholder: "데이터가 없습니다.",
        });
      },

      rebuildColumns(){
        // 동적 컬럼 구성 (현재 rows와 supCd, sggNameMap 기반)
        const prefix = supPrefixFromSupCd(this.supCd);
        const fieldSet = new Set();
        const cols = [{ title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true }];
        const choices = [];
        const headerByField = {};

        // rows[0] 기준으로 헤더 수집
        const sample = this.rows[0] || {};
        Object.keys(sample).forEach(k=>{
          if(k==='Year') return;
          fieldSet.add(k);
        });

        for(const field of Array.from(fieldSet)){
          const code = field.split('_')[1] || field; // field는 SGG코드만 들어있게 만들 예정이지만 안전망
          const name = this.sggNameMap[code] || code;
          const title = `${prefix}${name}`;
          cols.push({ title, field, headerHozAlign:"center", hozAlign:"right" });
          headerByField[field] = title;
          choices.push({ field, title });
        }

        this.headerByField = headerByField;
        this.sggChoices = choices;
        // 선택 초기화는 유지 (사용자 선택 보존)
        if(this.table){
          this.table.setColumns(cols);
          this.table.setData(this.rows);
        }
      },

      initChart(){
        // 캔버스 컨텍스트만 보관, 실제 인스턴스는 refreshChart에서 매번 재생성
        const el = document.getElementById('chart-result');
        this.chartCtx = el ? el.getContext('2d') : null;

        // Chart.js 메이저 버전 안전 판별 (2.x/3+)
        const ver = (typeof Chart !== 'undefined' && Chart.version) ? String(Chart.version) : '2.0.0';
        this.chartMajor = parseInt(ver.split('.')[0], 10) || 2;

        // 기존 인스턴스 제거
        if (this.chart) { try{ this.chart.destroy(); }catch{} this.chart = null; }
      },

      refreshChart(){
        if(!this.chartCtx) this.initChart();

        const yearsAll = this.years.slice();
        const selected = this.selectedFields.slice(); // 선택한 SGG(필드)

        // 통계는 기존과 동일(선택 SGG별, 전체 기간)
        const stats = {};
        for(const field of selected){
          const valid = yearsAll
            .map(y => (this.rows.find(r=>r.Year===y) || {})[field])
            .filter(v => v!=null && isFinite(v));
          if(valid.length){
            const min = Math.min(...valid);
            const max = Math.max(...valid);
            const avg = valid.reduce((a,b)=>a+b,0)/valid.length;
            const variance = valid.reduce((a,b)=>a+(b-avg)*(b-avg),0)/valid.length;
            const std = Math.sqrt(variance);
            stats[field] = {min,max,avg,std};
          }
        }
        this.stats = stats;

        // 차트 재생성 준비
        if(this.chart){ try{ this.chart.destroy(); }catch{} this.chart=null; }

        // === 차트 데이터 구성 ===
        let chartType = 'line';
        let labels = [];
        let datasets = [];

        if(this.chartMode === 'bar'){
          // ■ 묶은 막대: x축=선택 SGG, 범례=연도(최근 N개)
          chartType = 'bar';
          const yearsToPlot = yearsAll.slice(-this.maxBarYears);
          // x축 라벨: 선택 SGG의 표시명
          labels = selected.map(f => this.headerByField[f] || f);

          datasets = yearsToPlot.map(y=>{
            const data = selected.map(field=>{
              const row = this.rows.find(r=>r.Year===y) || {};
              const v = row[field];
              return (typeof v==='number' && isFinite(v)) ? v : null;
            });
            return (this.chartMajor < 3) ? {
              label: String(y),
              data,
              // v2 막대 간격 옵션
              categoryPercentage: 0.8,
              barPercentage: 0.8
            } : {
              label: String(y),
              data,
              categoryPercentage: 0.8,
              barPercentage: 0.8
            };
          });

        }else{
          // ■ 라인(기존): x축=연도, 범례=선택 SGG
          chartType = 'line';
          labels = yearsAll.map(String);
          datasets = selected.map(field=>{
            const label = this.headerByField[field] || field;
            const data = yearsAll.map(y=>{
              const row = this.rows.find(r=>r.Year===y) || {};
              const v = row[field];
              return (typeof v==='number' && isFinite(v)) ? v : null;
            });
            return (this.chartMajor < 3) ? {
              label, data, lineTension: 0.2, pointRadius: 2, borderWidth: 1, fill: false, spanGaps: true
            } : {
              label, data, tension: 0.2, pointRadius: 2, borderWidth: 1, fill: false, spanGaps: true
            };
          });
        }

        // === 옵션(v2/v3 자동 분기) ===
        const optsV2 = {
          responsive:true, maintainAspectRatio:false, animation:false,
          legend:{ display:true },
          scales: (chartType==='bar') ? {
            xAxes:[{ scaleLabel:{display:true,labelString:'SGG'}, stacked:false }],
            yAxes:[{ scaleLabel:{display:true,labelString:'Value'}, stacked:false, ticks:{beginAtZero:true} }]
          } : {
            xAxes:[{ scaleLabel:{display:true,labelString:'Year'} }],
            yAxes:[{ scaleLabel:{display:true,labelString:'Value'} }]
          }
        };
        const optsV3 = {
          responsive:true, maintainAspectRatio:false, animation:false,
          plugins:{ legend:{ display:true }, tooltip:{ enabled:true } },
          scales: (chartType==='bar') ? {
            x:{ title:{display:true,text:'SGG'} },
            y:{ title:{display:true,text:'Value'}, beginAtZero:true }
          } : {
            x:{ title:{display:true,text:'Year'} },
            y:{ title:{display:true,text:'Value'} }
          }
        };

        const cfg = (this.chartMajor < 3)
          ? { type: chartType, data: { labels, datasets }, options: optsV2 }
          : { type: chartType, data: { labels, datasets }, options: optsV3 };

        this.chart = new Chart(this.chartCtx, cfg);
      },

      async doSearch(){
        // 입력 검증
        const PERIOD_RE = /^\d{4}$/;
        if(!PERIOD_RE.test(String(this.fromYear||'')) || !PERIOD_RE.test(String(this.toYear||''))){
          ModalManager?.alertModal?.show?.("필수 값","기간(연도)을 확인하세요.");
          return;
        }
        if(!this.supCd){
          ModalManager?.alertModal?.show?.("필수 값","수요처를 선택하세요.");
          return;
        }
        if(this.altIdx===''){
          ModalManager?.alertModal?.show?.("필수 값","대안을 선택하세요.");
          return;
        }

        // 메타(대표 run 1개 기준) + 가중치
        try{
          const meta = await (window.DB?.getRunMeta?.({
            sup_cd: this.supCd,
            fromYear: String(this.fromYear),
            toYear: String(this.toYear)
          }) || null);
          if(meta) this.meta = meta;
          else this.meta = { transform: null, weight_scheme: null, wt_method: null };

          if(this.meta.weight_scheme==='custom'){
            const weights = await (window.DB?.getRunWeights?.({
              sup_cd: this.supCd,
              fromYear: String(this.fromYear),
              toYear: String(this.toYear)
            }) || []);
            this.weights = Array.isArray(weights)?weights:[];
          }else{
            this.weights = [];
          }
        }catch(e){ console.warn('meta', e); }

        // 데이터 로드 (pivot raw)
        let valueCol = 'norm';
        if(this.valueType==='wt') valueCol = 'wt';
        else if(this.valueType==='pct') valueCol = 'pct';

        let raw = [];
        try{
          raw = await (window.DB?.getPivotResults?.({
            sup_cd: this.supCd,
            fromYear: String(this.fromYear),
            toYear: String(this.toYear),
            alt_idx: Number(this.altIdx),
            valueType: valueCol
          }) || []);
        }catch(e){
          console.error(e);
          ModalManager?.dangerModal?.show?.("오류", e?.message || '조회 중 오류가 발생했습니다.');
          return;
        }

        // raw: [ { period, sgg_cd, val } ]
        // 연도 목록
        const a = String(this.fromYear), b = String(this.toYear);
        const lo = a < b ? a : b; const hi = a < b ? b : a;
        const years = [];
        for(let y=Number(lo); y<=Number(hi); y++) years.push(y);
        this.years = years;

        // sgg set
        const sggs = Array.from(new Set(raw.map(r=>String(r.sgg_cd))));
        // 피벗
        const rows = years.map(y=>{
          const out = { Year: y };
          for(const s of sggs){ out[s] = null; }
          return out;
        });
        for(const r of raw){
          const y = Number(r.period);
          const row = rows.find(it=>it.Year===y);
          if(row) row[r.sgg_cd] = (r.val==null?null:Number(r.val));
        }
        this.rows = rows;

        // 동적 컬럼 구성 및 데이터 바인딩
        this.rebuildColumns();

        // 기본 선택(최근 연도의 상위 3개 값)
        try{
          const last = rows[rows.length-1] || {};
          const entries = Object.entries(last).filter(([k])=>k!=='Year').map(([k,v])=>[k, Number(v)]);
          entries.sort((a,b)=> (isFinite(b[1])?b[1]:-Infinity) - (isFinite(a[1])?a[1]:-Infinity));
          this.selectedFields = entries.slice(0,3).map(([k])=>k);
        }catch{ this.selectedFields = []; }

        this.refreshChart();
      },
    },
    watch:{
      fromYear(){ this.loadAltOptions(); },
      toYear(){ this.loadAltOptions(); },
      supCd(){ this.loadAltOptions(); },
      valueType(){ this.doSearch(); },
    }
  };
})();
