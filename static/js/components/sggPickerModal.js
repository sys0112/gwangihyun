window.CommonComponents = window.CommonComponents || {};

window.CommonComponents.SggPickerModal = {
  name: 'SggPickerModal',
  props: {
    title: { type: String, default: '시군구 선택' },
    defaultSups: { type: Array, default: () => ['SUP002'] } // 기본 수요처(공업)
  },
  template: `
    <div class="modal fade" tabindex="-1" ref="modalEl" aria-hidden="true" data-bs-backdrop="static" data-bs-keyboard="false">
      <div class="modal-dialog modal-dialog-scrollable modal-lg" @click.stop>
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">{{ title }}</h5>
            <button type="button" class="btn-close" @click="close()"></button>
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
              <input type="text" class="form-control" v-model="sggQuery" placeholder="시군구명 입력" @keydown.enter.prevent>
            </div>

            <div class="table-responsive" style="max-height:50vh;">
              <table class="table table-sm align-middle">
                <thead>
                  <tr>
                    <th style="width:140px;">코드</th>
                    <th>이름</th>
                    <th style="width:120px;">추가</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="s in filteredSgg" :key="s.bjcd">
                    <td><code>{{ s.bjcd }}</code></td>
                    <td>{{ s.name }}</td>
                    <td>
                      <button class="btn btn-outline-primary btn-sm" type="button" @mousedown.stop.prevent="addSgg(s)">추가</button>
                    </td>
                  </tr>
                  <tr v-if="!filteredSgg.length">
                    <td colspan="3" class="text-center text-muted py-4">검색 결과가 없습니다.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="mt-2">
              <span
                class="badge rounded-pill text-bg-primary me-1"
                v-for="c in selectedCombos" :key="c.sup_cd + '_' + c.bjcd">
                {{ prefixForSup(c.sup_cd) + (c.name || c.bjcd) }}
                <i class="fa fa-times ms-1" role="button" @click="removeCombo(c.sup_cd, c.bjcd)"></i>
              </span>
            </div>
          </div>

          <div class="modal-footer">
            <button class="btn btn-secondary" type="button" @click.stop="close()">닫기</button>
            <button class="btn btn-primary"   type="button" @click.stop="apply()">선택 완료</button>
          </div>
        </div>
      </div>
    </div>
  `,
  data() {
    return {
      modal: null,
      sggOptions: [],
      sggQuery: '',
      modalSup: [],
      selectedCombos: [],
    };
  },
  computed: {
    filteredSgg() {
      const q = (this.sggQuery || '').trim().toUpperCase();
      if (!q) return this.sggOptions;
      return this.sggOptions.filter(s =>
        (s.name || '').toUpperCase().includes(q) || (s.bjcd || '').includes(q)
      );
    },
    selectedCombosMap() {
      const m = {};
      (this.selectedCombos || []).forEach(c => { m[`${c.sup_cd}_${c.bjcd}`] = true; });
      return m;
    }
  },
  async mounted() {
    // 시군구 목록 로드(전역 유틸)
    try {
      if (typeof loadSggOptions === 'function') {
        this.sggOptions = await loadSggOptions();
      }
    } catch (e) { console.warn(e); }

    // 부트스트랩 모달 핸들러
    this.modal = new bootstrap.Modal(this.$refs.modalEl, { backdrop: 'static', keyboard: false });
  },
  methods: {
    prefixForSup(sup) {
      return sup==='SUP001' ? '생_' : sup==='SUP002' ? '공_' : sup==='SUP003' ? '농_' : '';
    },
    open(opts = {}) {
      // 옵션: { preselected:[{sup_cd,bjcd,name}], defaultSups:['SUP002'] }
      this.selectedCombos = Array.isArray(opts.preselected) ? opts.preselected.slice() : [];
      const base = Array.isArray(opts.defaultSups) && opts.defaultSups.length ? opts.defaultSups : this.defaultSups;
      this.modalSup = base.slice();
      this.sggQuery = '';
      this.modal?.show?.();
    },
    close() { this.modal?.hide?.(); },
    addSgg(s) {
      const chosen = Array.isArray(this.modalSup) ? this.modalSup.slice() : [];
      if (!chosen.length) {
        ModalManager?.alertModal?.show?.("선택 필요", "수요처를 1개 이상 선택하세요.");
        return;
      }
      const existing = new Set((this.selectedCombos || []).map(c => `${c.sup_cd}_${c.bjcd}`));
      let next = this.selectedCombos || [];
      let added = 0;
      for (const sup of chosen) {
        const key = `${sup}_${s.bjcd}`;
        if (!existing.has(key)) {
          next = [...next, { sup_cd: sup, bjcd: s.bjcd, name: s.name }];
          existing.add(key);
          added++;
        }
      }
      if (added) this.selectedCombos = next;
    },
    removeCombo(sup_cd, bjcd) {
      this.selectedCombos = (this.selectedCombos || []).filter(c => !(c.sup_cd===sup_cd && c.bjcd===bjcd));
    },
    apply() {
      // 부모에게 선택 결과 전달
      this.$emit('apply', this.selectedCombos.slice());
      this.close();
    }
  }
};
