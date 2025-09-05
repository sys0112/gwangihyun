// /static/js/pages/data/data_input.js
// 데이터 입력 탭: 기간 → Year 행 생성, 시군구 모달에서 열 동적 추가
// - 인자 목록: DB에서 로드
// - 저장(analysis_value)은 다음 단계에서 배치 IPC로 붙일 TODO
function supCdFromPrefix(prefix) {
  const p = String(prefix || '').trim();
  if (/^생_?/.test(p)) return 'SUP001';
  if (/^공_?/.test(p)) return 'SUP002';
  if (/^농_?/.test(p)) return 'SUP003';
  return null;
};

window.DataInputComp = {
  name: 'DataInputComp',
  template: `
    <div class="d-flex flex-column" style="flex:1; min-height:0;">
      <!-- 검색영역 -->
      <div class="border rounded p-3 bg-light mb-2">
        <div class="row g-2 align-items-end">
          <div class="col-12 col-md-3">
            <label class="form-label">기간(From)</label>
            <input type="number" class="form-control form-control-sm" v-model.number="fromYear" placeholder="예: 2011">
          </div>
          <div class="col-12 col-md-3">
            <label class="form-label">기간(To)</label>
            <input type="number" class="form-control form-control-sm" v-model.number="toYear" placeholder="예: 2065">
          </div>
          <div class="col-12 col-md-4">
            <label class="form-label">인자명</label>
            <select class="form-select form-select-sm" v-model="paramId">
              <option value="">인자명 선택</option>
              <option v-for="p in paramOptions" :key="p.arg_id" :value="p.arg_id">{{ p.arg_nm }}</option>
            </select>
          </div>
          <div class="col-12 col-md-2 d-grid">
            <button class="btn btn-primary btn-sm" @click="buildYearRows">추가</button>
          </div>
        </div>
        <div class="row g-2 mt-1">
          <div class="col-12 col-md-6">
            <label class="form-label">수요처</label>
            <select class="form-select form-select-sm" v-model="supCd">
              <option value="">수요처 선택</option>
              <option value="SUP001">생활</option>
              <option value="SUP002">공업</option>
              <option value="SUP003">농업</option>
            </select>
          </div>
          <div class="col-12 col-md-6 d-grid">
            <button class="btn btn-outline-dark btn-sm mt-md-4" @click="openSggModal">+ 시군구(열) 추가</button>
          </div>
        </div>
        <div class="mt-2">
          <span
            class="badge rounded-pill text-bg-primary me-1"
            v-for="c in selectedCombos"
            :key="c.sup_cd + '_' + c.bjcd"
          >
            {{ prefixForSup(c.sup_cd) + c.name }}
            <i class="fa fa-times ms-1" role="button" @click="removeCombo(c.sup_cd, c.bjcd)"></i>
          </span>
        </div>
      </div>

      <!-- 그리드 -->
      <div class="border rounded d-flex flex-column" style="flex:1; min-height:0;">
        <div class="p-2 bg-secondary text-white fw-bold">✍️ 데이터 입력</div>
        <div id="grid-input-tab" style="flex:1; min-height:300px;"></div>
      </div>

      <div class="mt-2">
        <div class="row g-2">
          <div class="col-12 col-md-4">
            <button class="btn btn-success btn-sm w-100" @click="saveRows">데이터 저장</button>
          </div>
          <div class="col-12 col-md-4">
            <button class="btn btn-outline-success btn-sm w-100" @click="downloadCSV">CSV 내보내기</button>
          </div>
          <div class="col-12 col-md-4">
             <button class="btn btn-outline-primary btn-sm flex-fill" @click="pickExcel">엑셀(.xlsx) 불러오기</button>
            <input ref="excel" type="file" accept=".xlsx,.xls" class="d-none" @change="importExcelFromFile">
          </div>
        </div>
      </div>

      <!-- 시군구 선택 모달 -->
      <div class="modal fade" id="sggModalInput" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-scrollable modal-lg">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">시군구 선택</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="mb-2">
                <label class="form-label me-3">수요처 선택</label>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" type="checkbox" id="sup1" value="SUP001" v-model="modalSup">
                  <label class="form-check-label" for="sup1">생활</label>
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" type="checkbox" id="sup2" value="SUP002" v-model="modalSup">
                  <label class="form-check-label" for="sup2">공업</label>
                </div>
                <div class="form-check form-check-inline">
                  <input class="form-check-input" type="checkbox" id="sup3" value="SUP003" v-model="modalSup">
                  <label class="form-check-label" for="sup3">농업</label>
                </div>
              </div>
              <div class="input-group mb-2">
                <span class="input-group-text">검색</span>
                <input type="text" class="form-control" v-model="sggQuery" placeholder="시군구명 입력">
              </div>
              <div class="table-responsive" style="max-height:50vh;">
                <table class="table table-sm align-middle">
                  <thead>
                    <tr><th style="width:140px;">코드</th><th>이름</th><th style="width:120px;">추가</th></tr>
                  </thead>
                  <tbody>
                    <tr v-for="s in filteredSgg" :key="s.bjcd">
                      <td><code>{{ s.bjcd }}</code></td>
                      <td>{{ s.name }}</td>
                      <td>
                        <button class="btn btn-outline-primary btn-sm" @click="addSgg(s)">추가</button>
                      </td>
                    </tr>
                    <tr v-if="!filteredSgg.length"><td colspan="3" class="text-center text-muted py-4">검색 결과가 없습니다.</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-primary" data-bs-dismiss="modal" @click="applySggColumns">선택 완료</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  data() {
    return {
      fromYear: 2011,
      toYear: 2065,
      paramId: '',
      paramOptions: [],

      table: null,
      rows: [],
      // 선택된 (수요처×시군구) 콤보: [{ sup_cd:'SUP002', bjcd:'46130', name:'여수시' }, ...]
      selectedCombos: [],
      // 모달에서 체크된 수요처들
      modalSup: [],
      colPrefix: '공_',
      selectedSggs: [],   // [{bjcd,name}]
      sggOptions: [],     // 전체 시군구
      sggQuery: '',
      _modal: null,
    };
  },
  computed: {
    filteredSgg() {
      const q=(this.sggQuery||'').trim().toUpperCase();
      if(!q) return this.sggOptions;
      return this.sggOptions.filter(s => (s.name||'').toUpperCase().includes(q) || (s.bjcd||'').includes(q));
    },
    selectedCombosMap() {
      const m={};
      (this.selectedCombos||[]).forEach(c => { m[`${c.sup_cd}_${c.bjcd}`] = true; });
      return m;
    },
  },
  async mounted() {
    // 인자/시군구 로드
    try {
      this.paramOptions = await (window.DB?.getArgs({ limit: 999 }) || []);
    } catch(e) { console.warn(e); }
    try {
      // 프로젝트 공통 유틸: loadSggOptions() 사용(기존과 동일)
      if (typeof loadSggOptions === 'function') {
        this.sggOptions = await loadSggOptions();
      }
    } catch(e) { console.warn(e); }

    // 모달
    this.$nextTick(()=>{
      const el = document.getElementById('sggModalInput');
      if (el) this._modal = new bootstrap.Modal(el);
    });

    this.initTable();
  },
  beforeUnmount() {
    try { this.table?.destroy(); } catch {}
    this.table = null;
  },
  methods: {
    initTable() {
      this.$nextTick(() => {
        if (this.table) return;
        this.table = new Tabulator("#grid-input-tab", {
          // layout: "fitDataStretch",
          layout: "fitDataTable",  
          columnDefaults: { minWidth: 120 },
          virtualDomHoz: true,
          height: "100%",
          columns: [
            { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
          ],
          data: [],
          placeholder: "기간을 선택하고, 시군구 열을 추가한 뒤 값을 입력하세요."
        });
      });
    },
    makeYears(a, b) {
      const s = Math.min(+a, +b), e = Math.max(+a, +b);
      if (!Number.isFinite(s) || !Number.isFinite(e)) return [];
      const out=[]; for(let y=s;y<=e;y++) out.push(y); return out;
    },
    buildYearRows() {
      const years = this.makeYears(this.fromYear, this.toYear);
      if (!years.length) { alert('기간을 확인하세요.'); return; }

      const old = this.rows || [];
      const byY = Object.fromEntries(old.map(r => [String(r.Year), {...r}]));
      const next = years.map(y => byY[String(y)] || { Year: y });

      this.rows = next;
      this.table?.setData(next);
    },
    prefixForSup(sup) {
      return sup==='SUP001' ? '생_' : sup==='SUP002' ? '공_' : sup==='SUP003' ? '농_' : '';
    },

    openSggModal() {
      this.sggQuery = "";
      // 모달 수요처 기본값(원하면 유지)
      if (!this.modalSup.length) this.modalSup = ['SUP002'];
      this._modal?.show?.();
    },

    // 시군구 한 행에 대해, 체크된 수요처 모두 추가
    addSgg(s) {
      const chosen = Array.isArray(this.modalSup) ? this.modalSup.slice() : [];
      if (!chosen.length) {
        ModalManager?.alertModal?.show?.("선택 필요", "수요처를 1개 이상 선택하세요.");
        return;
      }
      let added = 0;
      for (const sup of chosen) {
        const key = `${sup}_${s.bjcd}`;
        if (!this.selectedCombosMap[key]) {
          this.selectedCombos.push({ sup_cd: sup, bjcd: s.bjcd, name: s.name });
          added++;
        }
      }
      if (added > 0) this.applySggColumns();
    },
    removeCombo(sup_cd, bjcd) {
      this.selectedCombos = (this.selectedCombos||[]).filter(c => !(c.sup_cd===sup_cd && c.bjcd===bjcd));
      this.applySggColumns();
    },
    applySggColumns() {
      const cols = [
        { title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true },
        ...(this.selectedCombos||[]).map(c => ({
          title: this.prefixForSup(c.sup_cd) + c.name,     // 예: 공_여수시
          field: `${c.sup_cd}_${c.bjcd}`,                  // 예: SUP002_46130
          editor: "input",
          headerHozAlign: "center",
          hozAlign: "right"
        }))
      ];
      const current = this.table?.getData() || [];
      this.table?.setColumns(cols);
      this.table?.setData(current);
    },

    deriveCombosFromTable() {
      // 이미 선택된 콤보가 있으면 그걸 우선 사용
      if (this.selectedCombos?.length) return this.selectedCombos;

      const bjcdToName = {};
      (this.sggOptions||[]).forEach(s => bjcdToName[s.bjcd] = s.name);

      const out = [];
      try {
        const cols = (this.table?.getColumns()||[]);
        for (const col of cols) {
          const f = col.getField?.() || '';
          const m = /^SUP00[1-3]_(\d+)$/.exec(String(f));
          if (!m) continue;
          const bjcd = m[1];
          const sup_cd = f.slice(0, 6); // "SUP001".."SUP003"
          out.push({ sup_cd, bjcd, name: bjcdToName[bjcd] || bjcd });
        }
      } catch(e) { console.warn(e); }
      return out;
    },

    async saveRows() {
      // 1) 필수값
      if (!this.paramId) {
        ModalManager.alertModal.show("필수 값", "인자명을 먼저 선택하세요.");
        return;
      }

      const tableRows = this.table?.getData() || [];
      if (!tableRows.length) {
        ModalManager.alertModal.show("필수 값", "기간(연도) 행을 먼저 구성하세요.");
        return;
      }

      // 선택된 콤보(없으면 테이블에서 유추)
      const combos = this.deriveCombosFromTable();
      if (!combos.length) {
        ModalManager.alertModal.show("필수 값", "시군구 열을 먼저 추가하거나, 엑셀을 불러오세요.");
        return;
      }

      // 2) sup_cd별 payload 분할
      const bySup = { SUP001: [], SUP002: [], SUP003: [] };
      for (const r of tableRows) {
        const period = String(r.Year ?? '').trim();
        if (!/^\d{4}$/.test(period)) continue;

        for (const c of combos) {
          const field = `${c.sup_cd}_${c.bjcd}`;
          const val = Number(r[field]);
          if (!Number.isFinite(val)) continue;
          bySup[c.sup_cd].push({ period, sgg_cd: c.bjcd, val });
        }
      }

      const counts = Object.values(bySup).reduce((a, arr)=>a+arr.length, 0);
      if (!counts) {
        ModalManager.alertModal.show("안내", "저장할 숫자 값이 없습니다. 그리드에 값을 입력해 주세요.");
        return;
      }

      // 3) 확인 후, 수요처별로 순차 저장 (saveValuesBulk가 sup_cd 단일만 받음)
      const yrs = tableRows.map(r => r.Year).filter(v => Number.isFinite(v)).length;
      ModalManager.confirmModal.show(
        "데이터 저장",
        `연도 ${yrs}개, 수요처·시군구 조합 ${combos.length}개\n` +
        `총 ${counts}건을 저장/수정합니다.\n\n계속하시겠습니까?`,
        async () => {
          try {
            let inserted=0, updated=0, total=0;
            for (const sup_cd of ['SUP001','SUP002','SUP003']) {
              const items = bySup[sup_cd];
              if (!items.length) continue;
              const res = await window.DB.saveValuesBulk({
                arg_id: Number(this.paramId),
                sup_cd,
                items
              });
              inserted += (res?.inserted||0);
              updated  += (res?.updated||0);
              total    += (res?.total||0);
            }
            ModalManager.alertModal.show("완료", `총 ${total}건 처리 (신규 ${inserted} / 수정 ${updated})`);
          } catch(e) {
            ModalManager.dangerModal.show("저장 실패", e?.message || "저장 중 오류가 발생했습니다.");
          }
        },
        () => {}
      );
    },

    downloadCSV() {
      this.table?.download("csv", "input_data.csv");
    },
    triggerImport() { this.$refs.import?.click?.(); },
    
    importCSV(evt) {
      const file = evt?.target?.files?.[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        const text = String(r.result || "");
        const rows = this.parseCSV(text);
        this.rows = rows;
        this.table?.setData(rows);

        // 헤더에 맞춰 컬럼도 재구성
        const fields = Object.keys(rows[0]||{});
        const cols=[];
        if (fields.includes('Year')) {
          cols.push({ title:"Year", field:"Year", width:90, headerHozAlign:"center", hozAlign:"center", frozen:true });
        }
        for (const f of fields) {
          if (f==='Year') continue;
          cols.push({ title:f, field:f, editor:"input", headerHozAlign:"center" });
        }
        this.table?.setColumns(cols);
      };
      r.readAsText(file, 'utf-8');
    },
    parseCSV(text) {
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (!lines.length) return [];
      const heads = lines[0].split(",").map(s=>s.trim());
      const out=[];
      for (let i=1;i<lines.length;i++){
        const cols = lines[i].split(",");
        const row={}; heads.forEach((h,idx)=>row[h]=cols[idx]??"");
        if (row.Year!=null && row.Year!=="") row.Year=Number(row.Year);
        out.push(row);
      }
      return out;
    },
    pickExcel() {
      // 파일 선택창 띄우기
      this.$refs.excel?.click?.();
    },

    async importExcelFromFile(e) {
      try {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!window.XLSX) {
          ModalManager?.dangerModal?.show?.("모듈 없음", "xlsx.full.min.js가 로드되지 않았습니다.");
          return;
        }

        // 1) 엑셀 파싱 (기존 그대로)
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheetName = wb.SheetNames.includes('Rel') ? 'Rel' : wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rawRows = XLSX.utils.sheet_to_json(ws, { defval: null });
        if (!rawRows.length) {
          ModalManager?.alertModal?.show?.("안내", "데이터가 없습니다.");
          return;
        }

        // 2) 헤더/매핑 (기존 로직 유지)
        const sample = rawRows[0] || {};
        const headersAll = Object.keys(sample).filter(h => h && h !== 'Year');
        const tagToSup = { "생": "SUP001", "공": "SUP002", "농": "SUP003" };
        const allowedTags = new Set(Object.keys(tagToSup));
        const nameToBjcd = {};
        (this.sggOptions || []).forEach(s => { nameToBjcd[s.name] = s.bjcd; });

        const colDefs = [
          { title: "Year", field: "Year", width: 90, headerHozAlign: "center", hozAlign: "center", frozen: true }
        ];
        const seenFields = new Set();
        const headerToField = {}; // 화면 헤더 → 내부 field
        const missed = [];

        for (const h of headersAll) {
          if (!h.includes("_")) continue;
          const [tagRaw, ...rest] = String(h).split("_");
          const tag = tagRaw.trim();
          const name = rest.join("_").trim();
          if (!allowedTags.has(tag)) continue;

          const sup_cd = tagToSup[tag];
          const bjcd = nameToBjcd[name];
          if (!bjcd) { missed.push(name); continue; }

          const field = `${sup_cd}_${bjcd}`;
          if (seenFields.has(field)) continue;
          seenFields.add(field);

          headerToField[h] = field;
          colDefs.push({
            title: h,
            field: field,
            headerHozAlign: "center",
            hozAlign: "right"
          });
        }

        if (colDefs.length === 1) {
          ModalManager?.dangerModal?.show?.("매핑 실패", "생_/공_/농_ 접두어 열을 찾지 못했습니다.");
          return;
        }

        // 3) 행 변환 (기존 유지)
        const rows = [];
        for (const r of rawRows) {
          const year = r.Year;
          if (year == null || String(year).trim() === "") continue;
          const out = { Year: Number(year) };
          for (const h of headersAll) {
            if (!(h in headerToField)) continue;
            const v = r[h];
            const num = Number(v);
            if (Number.isFinite(num)) out[headerToField[h]] = num;
          }
          rows.push(out);
        }

        // 4) 그리드 반영 (기존 유지)
        if (!this.table) {
          this.table = new Tabulator("#grid-input-tab", {
            layout: "fitDataTable",
            columnDefaults: { minWidth: 120 },
            virtualDomHoz: true,
            height: "100%",
            columns: colDefs,
            data: rows,
            placeholder: "데이터가 없습니다."
          });
        } else {
          this.table.setColumns(colDefs);
          this.table.setData(rows);
        }
        
        // 5) ★ 엑셀 헤더 → (수요처×시군구) 콤보 자동 구성
        const comboSet = new Set(Object.values(headerToField)); // ["SUP002_46130", ...]
        const bjcdToName = {};
        (this.sggOptions || []).forEach(s => { bjcdToName[s.bjcd] = s.name; });

        this.selectedCombos = Array.from(comboSet).map(key => {
          const [sup_cd, bjcd] = String(key).split('_');
          return { sup_cd, bjcd, name: bjcdToName[bjcd] || bjcd };
        });

        // 엑셀에서 잡힌 모든 수요처×시군구를 기준으로 컬럼을 재구성
        this.applySggColumns();

        if (missed.length) {
          ModalManager?.alertModal?.show?.("참고", `코드 매핑 실패 시군구(제외됨):\n- ${Array.from(new Set(missed)).join(", ")}`);
        }
      } catch (err) {
        console.error(err);
        ModalManager?.dangerModal?.show?.("실패", err?.message || "엑셀 불러오기 중 오류가 발생했습니다.");
      } finally {
        if (this.$refs.excel) this.$refs.excel.value = '';
      }
    }

  }
};
