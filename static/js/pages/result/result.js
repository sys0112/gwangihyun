window.ResultPage = {
  template: `
       <!-- 🔁 container 제거 / card 제거 / padding 제거 -->
          <div class="mt-2">
            <!-- 🔵 헤더 -->
            <div class="bg-primary text-white py-2 px-3">
              <small>Comprehensive River Watershed Assessment System</small>
            </div>

            <!-- 🔵 본문 -->
            <div style="height: calc(100vh - 160px); overflow-y: auto;">
              <div class="row px-3 pt-3"> <!-- 👈 약간 여백만 줌 -->
                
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

                <!-- 차트 (왼쪽 8열) -->
                <div class="col-md-8">
                  <canvas id="evalChart" height="300"></canvas>
                </div>

                <!-- 테이블 (오른쪽 4열) -->
                <div class="col-md-4 d-flex flex-column gap-3">
                  <div id="tabulator-table" style="min-height: 300px; overflow-y: auto;"></div>
                </div>
              </div>

              <!-- 하단 설명 -->
              <p class="text-center mt-3"><strong>(a) 유역평가(행정구역)</strong></p>
            </div>
          </div>

  `,
  data() {
    return {
        table: null,
        selectedYear: '',
        searchKeyword: '',
        tableData: [],
        filteredData: [],
        activeTab: 'actual',
        selectedDataName: '',
        unit: '',
        name: '',
    };
},
computed: {
    years() {
      const yearSet = new Set(this.tableData.map(row => row.year));
      return Array.from(yearSet).sort((a, b) => b - a);
    },
    totalValue() {
      return this.filteredData.reduce((sum, row) => sum + (row.value || 0), 0);
    }
  },
mounted() {
    //this.filteredData = [...this.tableData];
    this.initTable();
    this.renderChart();
},
methods: {
  renderChart(data = this.filteredData) {
    const grouped = {};

    // ✅ 연도별로 group
    data.forEach(row => {
        const year = row.year;
        if (!grouped[year]) grouped[year] = [];
        grouped[year].push(row.value);
    });

    const labels = Object.keys(grouped).sort(); // 연도 오름차순
    const values = labels.map(year => {
        const scores = grouped[year];
        const avg = scores.reduce((sum, v) => sum + v, 0) / scores.length;
        return Math.round(avg); // 평균 점수
    });

    const ctx = document.getElementById('evalChart').getContext('2d');
    if (this.chartInstance) this.chartInstance.destroy();

    this.chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: '년도별 평균 점수',
                data: values,
                backgroundColor: '#007bff'
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: true },
                tooltip: {
                    callbacks: {
                        label: (context) => `${context.label}년: ${context.raw}점`
                    }
                }
            },
            scales: {
                y: { beginAtZero: true, max: 100 }
            }
        }
    });
    },


    async insertSampleData() {
        try {
          await window.DB.insertSampleData(); // ← main에서 정의한 핸들러 호출
          const data = await window.DB.getResultData(); // 다시 SELECT
          this.tableData = data;
          this.filteredData = data;
          this.table.replaceData(data);
          this.renderChart();
        } catch (error) {
          alert("데이터 삽입 중 오류 발생: " + error.message);
        }
    },

    // async initTable() {
    //     //const data = await window.DB.getResultData();
    //     //this.tableData = data; 
    //     this.table = new Tabulator("#tabulator-table", {
            
    //         data: data,
    //         layout: "fitColumns",
    //         height: "300px",
    //         pagination: "local",
    //         paginationSize: 5,
    //         columns: [
    //             { title: "년도", field: "year", width: 80 },
    //             { title: "이름", field: "name" },
    //             { title: "값", field: "value" },
    //         ],
    //         rowClick: (e, row) => {
    //             // 특정 행 클릭 시 해당 데이터만 차트 렌더
    //             const rowData = row.getData();
    //             this.renderChart([rowData]);
    //         }
    //     });
    // },
    async initTable() {
      // ✅ 하드코딩된 샘플 데이터
      const data = [
          { year: 2020, name: "지역 A", value: 75 },
          { year: 2021, name: "지역 B", value: 82 },
          { year: 2022, name: "지역 C", value: 91 },
          { year: 2023, name: "지역 D", value: 68 },
      ];
  
      this.tableData = data;
      this.filteredData = [...data];
  
      this.table = new Tabulator("#tabulator-table", {
        data: this.filteredData,
        layout: "fitColumns",
        height: "300px",
        pagination: "local",
        paginationSize: 5,
        groupBy: "year", // ✅ 년도 기준 그룹
        groupHeader: function(value, count, data) {
            return `${value}년 (${count}건)`; // 그룹 헤더 출력 형식
        },
        columns: [
            { title: "년도", field: "year", width: 80 },
            { title: "이름", field: "name" },
            { title: "값", field: "value" },
        ],
        rowClick: (e, row) => {
            const rowData = row.getData();
            this.renderChart([rowData]);
        }
      });
      this.renderChart(); // 차트도 같이 그림
    },

    applyFilters() {
        this.filteredData = this.tableData.filter(row => {
            const matchesYear = this.selectedYear ? row.year === parseInt(this.selectedYear) : true;
            const matchesSearch = this.searchKeyword ? (row.name.includes(this.searchKeyword) || row.id.toString().includes(this.searchKeyword)) : true;
            return matchesYear && matchesSearch;
        });

        this.table.replaceData(this.filteredData);
        this.renderChart(); // 필터링 후 차트 다시 그림
    }
  }
};
