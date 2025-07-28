window.NetworkPage = {
  template: `
    <div style="display: flex; height: 100vh;">
      <!-- ✅ 왼쪽: 체크박스 패널 -->
      <div style="width: 240px; border-right: 1px solid #ccc; padding: 10px; overflow-y: auto;">
        <div v-for="(group, groupIndex) in checkboxGroups" :key="groupIndex">
          <strong>{{ group.label }}</strong>
          <div v-for="(item, itemIndex) in group.items" :key="itemIndex" class="form-check ms-2">
            <input class="form-check-input" type="checkbox" v-model="item.checked" :id="'chk-' + groupIndex + '-' + itemIndex">
            <label class="form-check-label" :for="'chk-' + groupIndex + '-' + itemIndex">{{ item.label }}</label>
          </div>
          <hr />
        </div>
      </div>

      <!-- ✅ 오른쪽: 지도 + 그리드 
      <div style="flex: 1; display: flex; flex-direction: column;">
        <div id="map" style="flex: 1; min-height: 400px;"></div>
        <div id="grid" style="height: 300px; border-top: 1px solid #ccc;"></div>
      </div>-->
      <div style="flex: 1;">
        <div id="map" style="width: 100%; height: 100%;"></div>
      </div>
    </div>

  `,
//  <canvas id="shp-canvas" width="1000" height="800" style="border:1px solid #ccc;"></canvas>
  data() {
    return {
      geojson: null,
      table: null,
      tempDir: null,
      map: null,
      labelField: 'SIG_KOR_NM',
      detectedCRS: 'EPSG:4326',
      checkboxGroups: [
        {
          //label: "유역",
          items: [
            { label: "상류유역", checked: false },
            { label: "중류유역", checked: false },
            { label: "하류유역", checked: false },
            { label: "상류유역", checked: false },
            { label: "중류유역", checked: false },
            { label: "하류유역", checked: false },
            { label: "상류유역", checked: false },
            { label: "중류유역", checked: false },
            { label: "하류유역", checked: false },
            { label: "상류유역", checked: false },
            { label: "중류유역", checked: false },
            { label: "하류유역", checked: false }
          ]
        },
        {
          //label: "시설",
          items: [
            { label: "취수장", checked: false },
            { label: "정수장", checked: false },
            { label: "하수처리장", checked: false },
            { label: "상류유역", checked: false },
            { label: "중류유역", checked: false },
            { label: "하류유역", checked: false },
            { label: "상류유역", checked: false },
            { label: "중류유역", checked: false },
            { label: "하류유역", checked: false },
            { label: "상류유역", checked: false },
            { label: "중류유역", checked: false },
            { label: "하류유역", checked: false }
          ]
        }
        // {
        //   label: "행정경계",
        //   items: [
        //     { label: "시군", checked: false },
        //     { label: "읍면동", checked: false }
        //   ]
        // }
      ]
    };
  },
  mounted() {
    this.initMap();
    this.patchShpWriteDownload();
    // proj4.defs("EPSG:5186", "+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=1000000 +y_0=2000000 +ellps=GRS80 +units=m +no_defs");
    // ol.proj.proj4.register(proj4);
  },
  methods: {
    initMap() {
      this.map = new ol.Map({
        target: 'map',
        layers: [
          new ol.layer.Tile({
            source: new ol.source.OSM(),
          }),
        ],
        view: new ol.View({
          center: ol.proj.fromLonLat([127.5, 36.5]),
          zoom: 7,
        }),
      });
    },
    patchShpWriteDownload() {
      if (!window.shpwrite || !window.JSZip || typeof JSZip.prototype.generateAsync !== 'function') {
        console.warn("JSZip or shpwrite not loaded properly");
        return;
      }

      // 기존 generate()를 generateAsync()로 대체
      window.shpwrite.download = function (geojson, options = {}) {
        const zip = new JSZip();
        const result = window.shpwrite.write(geojson, options);

        zip.file("shapefile.shp", result.shp);
        zip.file("shapefile.shx", result.shx);
        zip.file("shapefile.dbf", result.dbf);

        zip.generateAsync({ type: "blob" }).then(function (content) {
          const url = URL.createObjectURL(content);
          const a = document.createElement("a");
          a.href = url;
          a.download = (options.filename || "shapefile") + ".zip";
          a.click();
        });
      };
    },
    async handleFile(event) {
      const file = event.target.files[0];
      if (!file || !file.name.endsWith(".zip")) {
        alert("ZIP 형식의 Shapefile 압축 파일만 지원됩니다.");
        return;
      }

      try {
        const result = await window.ShapefileAPI.loadShapefileZip(file.path);
        this.geojson = result.geojson;
        this.tempDir = result.tempDir;
        const prjText = result.prjText;
        let detectedCRS = "EPSG:4326"; // fallback

        // ✅ prjText 기반 좌표계 감지
        if (prjText) {
          console.log("📄 .prj 내용:", prjText);

          if (
            prjText.includes("Korea_Central_Belt") || 
            prjText.includes("Central_Belt") ||
            (prjText.includes("False_Easting") && prjText.includes("200000.0"))
          ) {
            detectedCRS = "EPSG:5179"; // ✅ TM 중부
            proj4.defs("EPSG:5179", "+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=500000 +ellps=GRS80 +units=m +no_defs");
          } else if (
            prjText.includes("Unified_CS") ||
            (prjText.includes("False_Easting") && prjText.includes("1000000.0"))
          ) {
            detectedCRS = "EPSG:5186"; // ✅ UTM-K
            proj4.defs("EPSG:5186", "+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=1000000 +y_0=2000000 +ellps=GRS80 +units=m +no_defs");
          } else {
            console.warn("⚠️ 알 수 없는 .prj 포맷, EPSG:4326 fallback");
          }

          ol.proj.proj4.register(proj4);
        }

        console.log("📌 최종 적용 좌표계:", detectedCRS);
        this.detectedCRS = detectedCRS;
        const parsedFeatures = new ol.format.GeoJSON().readFeatures(this.geojson, {
          dataProjection: detectedCRS,
          featureProjection: "EPSG:3857"
        });

        if (parsedFeatures.length === 0) {
          alert("OpenLayers에서 GeoJSON을 읽을 수 없습니다. geometry 구조를 확인하세요.");
          return;
        }

        const vectorSource = new ol.source.Vector({
          features: parsedFeatures
        });

        const vectorLayer = new ol.layer.Vector({
          source: vectorSource,
          style: feature => {
            const label = feature.get(this.labelField) || '';
            return new ol.style.Style({
              fill: new ol.style.Fill({ color: 'rgba(100,150,255,0.5)' }),
              stroke: new ol.style.Stroke({ color: '#006400', width: 1 }),
              text: new ol.style.Text({
                text: label.toString(),
                font: '12px Pretendard, sans-serif',
                fill: new ol.style.Fill({ color: '#000' }),
                stroke: new ol.style.Stroke({ color: '#fff', width: 2 }),
                overflow: true
              })
            });
          }
        });

        this.map.addLayer(vectorLayer);

        const extent = vectorSource.getExtent();
        if (!ol.extent.isEmpty(extent)) {
          this.map.getView().fit(extent, { padding: [20, 20, 20, 20] });
        }
        console.log("📊 geojson feature 개수:", this.geojson.features.length);
        console.log("📊 첫 번째 feature properties:", this.geojson.features[0]?.properties);
        const rows = this.geojson.features.map((f, i) => ({ id: i, ...f.properties }));
        const columns = Object.keys(rows[0] || {}).map(key => ({
          title: key, field: key, editor: "input"
        }));

        if (this.table) this.table.destroy();

        this.table = new Tabulator("#grid", {
          data: rows,
          columns,
          layout: "fitColumns",
          height: "600px"
        });
      } catch (err) {
        console.error("❌ Shapefile 로딩 오류:", err);
        alert("Shapefile 로드에 실패했습니다. ZIP 파일을 사용하세요.");
      }
    },


    saveEdits() {
      console.log("지도반영 버튼 클릭");
      const newData = this.table.getData();
      newData.forEach(row => {
        const feature = this.geojson.features[row.id];
        Object.keys(row).forEach(key => {
          if (key !== "id") feature.properties[key] = row[key];
        });
      });

      const detectedCRS = 'EPSG:5179';  // 또는 기존 저장된 좌표계 재활용

      const updatedFeatures = new ol.format.GeoJSON().readFeatures(this.geojson, {
        dataProjection: detectedCRS,
        featureProjection: "EPSG:3857"
      });

      const newSource = new ol.source.Vector({ features: updatedFeatures });

      const newLayer = new ol.layer.Vector({
        source: newSource,
        style: feature => {
          const label = feature.get(this.labelField) || '';
          return new ol.style.Style({
            fill: new ol.style.Fill({ color: 'rgba(100,150,255,0.5)' }),
            stroke: new ol.style.Stroke({ color: '#006400', width: 1 }),
            text: new ol.style.Text({
              text: label.toString(),
              font: '12px Pretendard, sans-serif',
              fill: new ol.style.Fill({ color: '#000' }),
              stroke: new ol.style.Stroke({ color: '#fff', width: 2 }),
              overflow: true
            })
          });
        }
      });

      // 기존 벡터 레이어 제거
      this.map.getLayers().getArray().forEach(layer => {
        if (layer instanceof ol.layer.Vector) {
          this.map.removeLayer(layer);
        }
      });

      this.map.addLayer(newLayer);
    },

    drawGeojsonOnCanvas(geojson) {
      const canvas = document.getElementById("shp-canvas");
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const bounds = this.getGeojsonBounds(geojson);
      const padding = 20; // 여백 추가
      const scaleX = (canvas.width - 2 * padding) / (bounds.maxX - bounds.minX);
      const scaleY = (canvas.height - 2 * padding) / (bounds.maxY - bounds.minY);
      const scale = Math.min(scaleX, scaleY);

      geojson.features.forEach(f => {
        const props = f.properties;
        const geom = f.geometry;
        if (!geom || !geom.coordinates) return;

        ctx.fillStyle = "rgba(200, 200, 200, 0.6)";
        ctx.strokeStyle = "#006400";

        const drawRing = (ring) => {
          ctx.beginPath();
          ring.forEach(([x, y], i) => {
            const cx = padding + (x - bounds.minX) * scale;
            const cy = canvas.height - padding - (y - bounds.minY) * scale;
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          });
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        };

        if (geom.type === "Polygon") {
          geom.coordinates.forEach(drawRing);
          this.drawLabel(ctx, geom.coordinates[0], bounds, scale, props, padding);
        }

        if (geom.type === "MultiPolygon") {
          geom.coordinates.forEach(poly => {
            poly.forEach(drawRing);
            this.drawLabel(ctx, poly[0], bounds, scale, props, padding);
          });
        }
      });
    },

    getPolygonCentroid(coords) {
      let area = 0, cx = 0, cy = 0;
      for (let i = 0, len = coords.length - 1; i < len; i++) {
        const [x0, y0] = coords[i];
        const [x1, y1] = coords[i + 1];
        const a = x0 * y1 - x1 * y0;
        area += a;
        cx += (x0 + x1) * a;
        cy += (y0 + y1) * a;
      }
      area *= 0.5;
      cx /= (6.0 * area);
      cy /= (6.0 * area);
      return [cx, cy];
    },

    drawLabel(ctx, coords, bounds, scale, props, padding) {
      ctx.font = "12px 'Pretendard', sans-serif";
      ctx.fillStyle = "black";
      ctx.textAlign = "center";

      const centroid = this.getPolygonCentroid(coords);
      const cx = padding + (centroid[0] - bounds.minX) * scale;
      const cy = ctx.canvas.height - padding - (centroid[1] - bounds.minY) * scale;

      const label = props[this.labelField] || "";
      if (label) ctx.fillText(label, cx, cy);
    },

    getGeojsonBounds(geojson) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

        geojson.features.forEach(f => {
        const geom = f.geometry;

        if (!geom) return;

        const updateBounds = (coords) => {
          coords.forEach(([x, y]) => {
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          });
        };

        if (geom.type === 'Point') {
          const [x, y] = geom.coordinates;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }

        else if (geom.type === 'LineString') {
          updateBounds(geom.coordinates);
        }

        else if (geom.type === 'Polygon') {
          geom.coordinates.forEach(ring => updateBounds(ring));
        }

        else if (geom.type === 'MultiPolygon') {
          geom.coordinates.forEach(polygon => {
            polygon.forEach(ring => updateBounds(ring));
          });
        }
      });

      return { minX, minY, maxX, maxY };
    },


    saveCanvasAsImage() {
      const canvas = document.getElementById('shp-canvas');
      const link = document.createElement('a');
      link.download = 'shapefile_map.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    },
    async saveOriginal() {
      if (!this.geojson) {
        alert("Shapefile을 먼저 불러와야 합니다.");
        return;
      }

      try {
        // Vue Proxy 제거 후 문자열화
        const cleanGeojson = JSON.parse(JSON.stringify(this.geojson));
        const geojsonString = JSON.stringify(cleanGeojson);

        // 문자열로 전달
        const zipPath = await window.ShapefileAPI.saveModified(geojsonString);
        const result = await window.ShapefileAPI.saveModified(geojsonString);
        alert("저장 완료:\n" + Object.values(result).join('\n'));
      } catch (e) {
        console.error("Shapefile 저장 실패:", e);
        alert("Shapefile 저장 실패: " + e.message);
      }
    },
    async saveModified() {
      try {
        this.saveEdits(); // 테이블 변경사항 반영

        const pureGeojson = JSON.parse(JSON.stringify(this.geojson));
        const result = await window.ShapefileAPI.exportEditedShapefile({
          geojson: pureGeojson,
          tempDir: this.tempDir
        });

        alert("✅ SHP 저장 완료: " + result.path);

        // ✅ 자동 다운로드
        const a = document.createElement('a');
        a.href = "file://" + result.path;
        a.download = "shapefile_export.zip";
        document.body.appendChild(a); // 일부 브라우저에서 필요
        a.click();
        document.body.removeChild(a);

      } catch (err) {
        console.error("❌ SHP 저장 실패:", err);
        alert("SHP 저장 실패: " + err.message);
      }
    }


  }
  
};
