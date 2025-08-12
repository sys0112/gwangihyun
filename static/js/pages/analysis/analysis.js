window.AnalysisPage = {
  template: `
    <div class="d-flex" style="min-height: 600px;">

      <!-- ✅ 좌측: 분석 조건 설정 -->
      <div class="flex-grow-1 pe-3">
        <div class="border p-3 bg-light rounded mb-3">

          <!-- 조건 입력 -->
          <div class="row mb-2">
            <div class="col-md-3">
              <label class="form-label">수요처</label>
              <select class="form-select form-select-sm">
                <option>선택</option>
                <option>수요처 A</option>
                <option>수요처 B</option>
              </select>
            </div>
            <div class="col-md-3">
              <label class="form-label">분석기간</label>
              <div class="d-flex align-items-center">
                <input type="number" class="form-control form-control-sm text-center me-1" id="startYear" placeholder="시작년도" min="2000" max="2100" />
                <span class="mx-1">~</span>
                <input type="number" class="form-control form-control-sm text-center ms-1" id="endYear" placeholder="종료년도" min="2000" max="2100" />
              </div>
            </div>
            <div class="col-md-3">
              <label class="form-label">시나리오</label>
              <select class="form-select form-select-sm">
                <option>시나리오1</option>
                <option>시나리오2</option>
              </select>
            </div>
            <div class="col-md-3">
              <label class="form-label">대안</label>
              <select class="form-select form-select-sm">
                <option>대안1</option>
                <option>대안2</option>
              </select>
            </div>
          </div>

          <!-- 표준화 및 수식 선택 -->
          <div class="row mb-2">
            <div class="col-md-3">
              <label class="form-label">표준화 방법</label>
              <div class="form-check">
                <input class="form-check-input" type="radio" name="std" id="zscore" />
                <label class="form-check-label" for="zscore">Z-score</label>
              </div>
              <div class="form-check">
                <input class="form-check-input" type="radio" name="std" id="rescaling" />
                <label class="form-check-label" for="rescaling">Rescaling</label>
              </div>
              <!--<div class="form-check">
                <input class="form-check-input" type="radio" name="std" id="none" />
                <label class="form-check-label" for="none">표준화 안함</label>
              </div>-->
            </div>
            
            <div class="col-md-3">
              <!--
              <label class="form-label">수식 선택</label>
              
              <div class="form-check">
                <input class="form-check-input" type="radio" name="formula" id="formula1" />
                <label class="form-check-label" for="formula1">ΣP = ...</label>
              </div>
              <div class="form-check">
                <input class="form-check-input" type="radio" name="formula" id="formula2" />
                <label class="form-check-label" for="formula2">IP = ...</label>
              </div>
              -->
            </div>
            <div class="col-md-6">
              <label class="form-label">분석 메모</label>
              <input class="form-control form-control-sm" />
            </div>
          </div>

        </div>

        <!-- 🔻 3분할 그리드 -->
        <div class="d-flex justify-content-between" style="gap: 10px;">
          <div class="flex-fill border rounded">
            <div class="p-1 bg-light border-bottom fw-bold">인자 목록</div>
            <div id="grid-rawdata" style="height: 250px;"></div>
          </div>
          <div class="flex-fill border rounded">
            <div class="p-1 bg-light border-bottom fw-bold">분야 매핑</div>
            <div id="grid-category" style="height: 250px;"></div>
          </div>
          <div class="flex-fill border rounded">
            <div class="p-1 bg-light border-bottom fw-bold">가중치 설정</div>
            <div id="grid-weight" style="height: 250px;"></div>
          </div>
        </div>
      </div>

      <!-- ✅ 우측: 실행 및 요약 -->
      <div style="width: 260px;">
        <div class="border p-3 bg-white rounded mb-3">
          <!--
          <label class="form-label fw-bold">분석방법</label>
          <div class="form-check">
            <input class="form-check-input" type="radio" name="analysis" id="psr" />
            <label class="form-check-label" for="psr">PSR 분석</label>
          </div>
          <div class="form-check">
            <input class="form-check-input" type="radio" name="analysis" id="factor" />
            <label class="form-check-label" for="factor">요인 분석</label>
          </div>

          <hr>
          -->
          <label class="form-label fw-bold">가중치 방식</label>
          <div class="form-check">
            <input class="form-check-input" type="radio" name="weight" id="equal" />
            <label class="form-check-label" for="equal">동일가중치</label>
          </div>
          <!--
          <div class="form-check">
            <input class="form-check-input" type="radio" name="weight" id="entropy" />
            <label class="form-check-label" for="entropy">Entropy</label>
          </div>
          -->
          <div class="form-check">
            <input class="form-check-input" type="radio" name="weight" id="custom" />
            <label class="form-check-label" for="custom">사용자 정의</label>
          </div>
        </div>

        <!-- 버튼 -->
        <div class="d-grid gap-2">
          <button class="btn btn-primary btn-sm">분석 실행</button>
          <button class="btn btn-secondary btn-sm" @click="confirmReset">설정 초기화</button>
        </div>
      </div>
    </div>
  `,
  data() {
    return {};
  },
  mounted() {
    setTimeout(() => {
        console.log("랜더링");
        this.initRawDataGrid();
        console.log("✅ initRawDataGrid 호출됨");
        this.initCategoryGrid();
        this.initWeightGrid();
    }, 300);  // 100~300ms 정도로 시작
  },
  methods: {
    async initRawDataGrid() {
        console.log("✅ initRawDataGrid 진입");
        const data = await window.DB.getRawData();
        console.log("📊 데이터 확인", data);
        const self = this;
        if (this.table) {
            this.table.destroy();
            this.table = null;
            document.querySelector('#grid-rawdata').innerHTML = '';
        }
        this.table = new Tabulator("#grid-rawdata", {
            data,
            layout: "fitColumns",
            //selectable: 1,
            columns: [
              { title: "코드", field: "code", editor: "input", width: 80 },
              { title: "인자명", field: "name", editor: "input" },
              { title: "단위", field: "unit", editor: "input", width: 80 },
              { title: "설명", field: "description", editor: "input" }
            ]
        });
        console.log("📦 Tabulator Mounted for RawData");
    },
    async initCategoryGrid() {
        const data = await window.DB.getCategoryData();
        new Tabulator("#grid-category", {
        data,
        layout: "fitColumns",
        columns: [
          { title: "코드", field: "code", editor: "input", width: 80 },
          { title: "변수", field: "variable", editor: "input" },
          { title: "분야명", field: "category", editor: "input" }
        ]
        });
    },
    async initWeightGrid() {
        const data = await window.DB.getWeightData();
        new Tabulator("#grid-weight", {
        data,
        layout: "fitColumns",
        columns: [
          { title: "코드", field: "code", width: 80 },
          { title: "인자명", field: "name" },
          {
            title: "가중치",
            field: "weight",
            editor: "number",
            hozAlign: "right",
            formatter: "money",
            formatterParams: {
              precision: 2
            }
          }
        ]
        });
    },
    confirmReset() {
      ModalManager.confirmModal.show(
        "설정 초기화",
        "설정을 초기화하시겠습니까?",
        () => {
          //this.resetSettings();  // ✅ 확인 눌렀을 때 실행할 로직
        },
        () => {
          console.log("초기화 취소됨");
        }
      );
      // ModalManager.dangerModal.show("⚠️ 위험", "이 작업은 되돌릴 수 없습니다!");
    },

  }
};
