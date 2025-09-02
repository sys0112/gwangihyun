// /static/js/pages/data/data_param.js
// 인자 입력 탭: analysis_arg 연동 (get/add/update/delete)

window.DataParamComp = {
  name: 'DataParamComp',
  template: `
    <div class="d-flex flex-column" style="flex:1; min-height:0;">
      <div class="d-flex gap-2 mb-2">
        <button class="btn btn-outline-primary btn-sm" @click="addRow">+ 인자 추가</button>
        <button class="btn btn-primary btn-sm" @click="saveRows">저장</button>
        <button class="btn btn-outline-danger btn-sm" @click="deleteSelected">선택 삭제</button>
        <div class="ms-auto form-text">※ 최대 20개 인자까지 추가 가능</div>
      </div>

      <div class="border rounded d-flex flex-column" style="flex:1; min-height:0;">
        <div class="p-2 bg-secondary text-white fw-bold">🧩 인자 입력</div>
        <div id="grid-param-tab" style="flex:1; min-height:300px;"></div>
      </div>
    </div>
  `,
  data() {
    return {
      table: null,
    };
  },
  async mounted() {
    this.initTable();
    await this.reload();
  },
  beforeUnmount() {
    try { this.table?.destroy(); } catch {}
    this.table = null;
  },
  methods: {
    initTable() {
      this.$nextTick(() => {
        if (this.table) return;
        this.table = new Tabulator("#grid-param-tab", {
          layout: "fitColumns",
          height: "100%",
          selectable: true,
          columns: [
            { title:"#", field:"no", width:60, hozAlign:"center", headerHozAlign:"center" },
            { title:"arg_id", field:"arg_id", width:90, hozAlign:"center", headerHozAlign:"center", visible:false },
            { title:"인자명", field:"arg_nm", editor:"input", validator:["required"] },
            { title:"단위", field:"unit", width:120, editor:"input" },
            { title:"설명", field:"description", editor:"input" },
          ],
          data: [],
          placeholder: "인자 정보를 입력하세요."
        });
      });
    },
    async reload() {
        try {
            const list = await (window.DB?.getArgs({ limit: 999 }) || []);
            const mapped = list.map((r, idx) => ({ no: idx+1, ...r }));
            this.table?.setData(mapped);
        } catch(e) {
            ModalManager.dangerModal.show("오류", "인자 목록을 불러오지 못했습니다.");
        }
    },
    addRow() {
      const rows = this.table?.getData() || [];
      if (rows.length >= 20) { alert('인자는 최대 20개까지 추가할 수 있습니다.'); return; }
      const no = rows.length ? Math.max(...rows.map(r=>r.no||0))+1 : 1;
      this.table?.addRow({ no, arg_nm:"", unit:"", description:"" });
    },
    // 저장
    async saveRows() {
        const data = this.table?.getData() || [];
        if (data.length > 20) {
            ModalManager.alertModal.show("제한", "인자는 최대 20개까지 저장할 수 있습니다.");
            return;
        }
        const valid = data.filter(r => (r.arg_nm || "").trim());
        const newCnt = valid.filter(r => !r.arg_id).length;
        const updCnt = valid.length - newCnt;
        const total  = valid.length;

        ModalManager.confirmModal.show(
            "인자 저장",
            `총 ${total}개의 인자를 저장하시겠습니까?\n(신규 ${newCnt} / 수정 ${updCnt})`,
            async () => {
            if (!window.DB?.addArg || !window.DB?.updateArg) {
                ModalManager.dangerModal.show("연결 오류", "window.DB가 준비되지 않았습니다. preload/main 설정을 확인하세요.");
                return;
            }
            try {
                for (const r of valid) {
                const payload = { arg_nm: r.arg_nm, unit: r.unit, description: r.description };
                if (r.arg_id) {
                    await window.DB.updateArg({ arg_id: r.arg_id, ...payload });
                } else {
                    const created = await window.DB.addArg(payload);
                    r.arg_id = created.arg_id;
                    this.table?.updateData([r]);
                }
                }
                ModalManager.alertModal.show("완료", "인자 저장이 완료되었습니다.");
                await this.reload();
            } catch (e) {
                ModalManager.dangerModal.show("저장 실패", e?.message || "저장 중 오류가 발생했습니다.");
            }
            },
            () => { console.log("인자 저장 취소"); }
        );
    },

    // 삭제
    async deleteSelected() {
        const sel = this.table?.getSelectedData() || [];
        const ids = sel.map(r => r.arg_id).filter(Boolean);
        if (!ids.length) {
            ModalManager.alertModal.show("안내", "삭제할 인자를 선택하세요.");
            return;
        }
        if (!window.DB?.deleteArgs) {
            ModalManager.dangerModal.show("연결 오류", "window.DB가 준비되지 않았습니다. preload/main 설정을 확인하세요.");
            return;
        }
        ModalManager.confirmModal.show(
            "인자 삭제",
            `선택한 ${ids.length}개의 인자를 삭제하시겠습니까?\n(분석값에 사용 중인 인자는 삭제되지 않습니다)`,
            async () => {
            try {
                await window.DB.deleteArgs({ ids });
                const rows = this.table.getSelectedRows();
                rows.forEach(r => r.delete());
                ModalManager.alertModal.show("완료", "선택한 인자를 삭제했습니다.");
            } catch (e) {
                ModalManager.dangerModal.show("삭제 실패", e?.message || "삭제 중 오류가 발생했습니다.");
            }
            },
            () => { console.log("인자 삭제 취소"); }
        );
    }
  }
};
