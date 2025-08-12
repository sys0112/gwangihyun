/* global ol, proj4 */

// ===============================
// 1) 레이어 카탈로그 (샘플)
//    - zip 경로만 실제 파일로 교체하세요.
//    - labelField 값은 "자동"이 기본 (첫 번째 문자열 컬럼 자동선택)
// ===============================
const LAYER_CATALOG = [
  {
    group: "수계",
    items: [
      { key: "rivers",   label: "하천",        zip: "files/LSMD_CONT_UJ301_busan.zip",   geom: "line",    labelField: "", styleKey: "river" },
      { key: "counties", label: "행정경계",    zip: "files/LSMD_CONT_UJ301_chungbuk.zip", geom: "polygon", labelField: "", styleKey: "county" },
    ],
  },
  {
    group: "거점",
    items: [
      { key: "city",        label: "도시",            zip: "files/LSMD_CONT_UJ301_chungnam.zip", geom: "point", labelField: "", styleKey: "city" },
      { key: "treat",       label: "하수처리장",      zip: "files/LSMD_CONT_UJ301_incheon.zip",  geom: "point", labelField: "", styleKey: "treat" },
      { key: "intake",      label: "취수장",          zip: "files/LSMD_CONT_UJ301_jeju.zip",     geom: "point", labelField: "", styleKey: "intake" },
      { key: "groundwater", label: "지하수",          zip: "files/LSMD_CONT_UJ301_jeonnam.zip",  geom: "point", labelField: "", styleKey: "groundwater" },
      { key: "reservoir",   label: "저수지",          zip: "files/LSMD_CONT_UJ301_sejong.zip",   geom: "point", labelField: "", styleKey: "reservoir" },
      { key: "ecology",     label: "생태유지량 지점", zip: "files/LSMD_CONT_UJ301_seoul.zip",    geom: "point", labelField: "", styleKey: "ecology" },
      { key: "demand",      label: "주요필요수량",    zip: "files/LSMD_CONT_UJ301_ulsan.zip",    geom: "point", labelField: "", styleKey: "demand" },
    ],
  },
  {
    group: "연결/흐름",
    items: [
      { key: "supply_green", label: "공급선(녹색)", zip: "files/hangangseohae.zip", geom: "line", labelField: "", styleKey: "flow_green" },
      { key: "supply_red",   label: "공급선(빨강)", zip: "files/anseongcheon.zip",   geom: "line", labelField: "", styleKey: "flow_red" },
    ],
  },
];

// ===============================
// 2) 연결 규칙 (동적)
//    - UI에서 추가/삭제 가능
//    - 동일 값 매칭: from.field == to.field
// ===============================
// shape: { id, fromLayer, fromField, toLayer, toField, styleKey }

// ===============================
// 3) 좌표계 유틸
// ===============================
const PROJ_DEFS = {
  "EPSG:5179": "+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=500000 +ellps=GRS80 +units=m +no_defs",
  "EPSG:5181": "+proj=tmerc +lat_0=38 +lon_0=125 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs",
  "EPSG:5183": "+proj=tmerc +lat_0=38 +lon_0=129 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs",
  "EPSG:5186": "+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs",
};
function ensureProjDef(epsg) {
  if (epsg && PROJ_DEFS[epsg]) proj4.defs(epsg, PROJ_DEFS[epsg]);
  ol.proj.proj4.register(proj4);
}
function detectEpsgFromPrj(prjText) {
  if (!prjText) return null;
  const authMatches = [...prjText.matchAll(/AUTHORITY\["EPSG","(\d+)"\]/gi)];
  const isProjected = /PROJCS\["/i.test(prjText) || /PROJECTION\["/i.test(prjText);
  const preferred = authMatches.map(m => m[1]).find(c => /^(5181|5183|5186)$/.test(c));
  if (preferred) return `EPSG:${preferred}`;
  if (isProjected && authMatches.length) return `EPSG:${authMatches[authMatches.length - 1][1]}`;
  if (authMatches.length) return `EPSG:${authMatches[0][1]}`;
  const get = (name) => {
    const r = new RegExp(`PARAMETER\\["${name}",\\s*([\\d.+-]+)\\]`, "i");
    const m = prjText.match(r);
    return m ? parseFloat(m[1]) : undefined;
  };
  const lon0 = get("central_meridian");
  const lat0 = get("latitude_of_origin");
  const k    = get("scale_factor") ?? 1;
  const x0   = get("false_easting");
  const y0   = get("false_northing");
  if ([lon0, lat0, x0, y0].every(v => typeof v === "number")) {
    const tmp = "EPSG:KOR_TMP";
    const projStr = `+proj=tmerc +lat_0=${lat0} +lon_0=${lon0} +k=${k} +x_0=${x0} +y_0=${y0} +ellps=GRS80 +units=m +no_defs`;
    proj4.defs(tmp, projStr);
    return tmp;
  }
  return null;
}
function cleanProps(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj ?? {})) {
    out[k] = (typeof v === "string") ? v.replace(/\u0000/g, "").trim() : v;
  }
  return out;
}

// ===============================
// 4) 스타일팩 + 화살표
// ===============================
function styleFactory(styleKey, labelText = "") {
  const text = new ol.style.Text({
    text: labelText || "",
    font: "12px Pretendard, sans-serif",
    fill: new ol.style.Fill({ color: "#000" }),
    stroke: new ol.style.Stroke({ color: "#fff", width: 2 }),
    overflow: true,
    offsetY: -14,
  });
  switch (styleKey) {
    case "river":      return new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#13b5ea", width: 2 }), text });
    case "county":     return new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#9e7b57", width: 1 }), fill: new ol.style.Fill({ color: "rgba(0,0,0,0)" }), text });
    case "city":       return new ol.style.Style({ image: new ol.style.Circle({ radius: 6, fill: new ol.style.Fill({ color: "#d32f2f" }), stroke: new ol.style.Stroke({ color: "#7f0000", width: 1 }) }), text });
    case "treat":      return new ol.style.Style({ image: new ol.style.Circle({ radius: 6, fill: new ol.style.Fill({ color: "#795548" }), stroke: new ol.style.Stroke({ color: "#4e342e", width: 1 }) }), text });
    case "intake":     return new ol.style.Style({ image: new ol.style.RegularShape({ points: 4, radius: 7, angle: Math.PI/4, fill: new ol.style.Fill({ color: "#8e24aa" }), stroke: new ol.style.Stroke({ color: "#4a148c", width: 1 }) }), text });
    case "groundwater":return new ol.style.Style({ image: new ol.style.RegularShape({ points: 4, radius: 7, angle: 0, fill: new ol.style.Fill({ color: "#2e7d32" }), stroke: new ol.style.Stroke({ color: "#1b5e20", width: 1 }) }), text });
    case "reservoir":  return new ol.style.Style({ image: new ol.style.RegularShape({ points: 4, radius: 7, angle: Math.PI/4, fill: new ol.style.Fill({ color: "#00acc1" }), stroke: new ol.style.Stroke({ color: "#006064", width: 1 }) }), text });
    case "ecology":    return new ol.style.Style({ image: new ol.style.RegularShape({ points: 5, radius: 8, radius2: 4, fill: new ol.style.Fill({ color: "#ec407a" }), stroke: new ol.style.Stroke({ color: "#ad1457", width: 1 }) }), text });
    case "demand":     return new ol.style.Style({ image: new ol.style.Circle({ radius: 6, fill: new ol.style.Fill({ color: "#fb8c00" }), stroke: new ol.style.Stroke({ color: "#e65100", width: 1 }) }), text });
    case "flow_green": return new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#2e7d32", width: 2 }) });
    case "flow_red":   return new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#c62828", width: 2 }) });
    default:            return new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#333", width: 1 }), text });
  }
}
function makeArrowStyles(styleKey, start, end) {
  const base = styleFactory(styleKey, "");
  const stroke = base.getStroke();
  const color = stroke ? stroke.getColor() : "#333";
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const rotation = Math.atan2(dy, dx);
  const arrowHead = new ol.style.Style({
    geometry: new ol.geom.Point(end),
    image: new ol.style.RegularShape({ points: 3, radius: 9, rotation, angle: Math.PI/2, fill: new ol.style.Fill({ color }) }),
  });
  return [base, arrowHead];
}

// ===============================
// 5) Vue 컴포넌트
// ===============================
window.NetworkPage = {
  template: `
    <div style="display:flex;flex-direction:column;height:100vh;">
      <div style="padding:10px;border-bottom:1px solid #ccc;display:flex;gap:8px;align-items:center;">
        <input type="file" accept=".zip" @change="handleFile" />
        <span style="color:#666;">(왼쪽 체크박스는 카탈로그 ZIP을 사용)</span>
      </div>

      <div style="flex:1;display:flex;height:100%;">
        <!-- 좌측: 레이어 체크 + 라벨필드 선택 + 연결규칙 -->
        <div style="width:300px;border-right:1px solid #ccc;padding:10px;overflow-y:auto;">
          <div v-for="(group, gIdx) in checkboxGroups" :key="gIdx" style="margin-bottom:8px;">
            <strong>{{ group.label }}</strong>
            <div v-for="(item, iIdx) in group.items" :key="item.key" class="ms-2" style="padding:6px 0;border-bottom:1px dashed #ddd;">
              <label style="display:flex;gap:6px;align-items:center;">
                <input class="form-check-input" type="checkbox" v-model="item.checked" @change="onToggleLayer(item)">
                <span>{{ item.label }}</span>
              </label>

              <div v-if="layerStore.has(item.key)" style="margin-top:6px;">
                <div style="font-size:12px;color:#666;margin-bottom:4px;">라벨 필드</div>
                <select class="form-select form-select-sm" v-model="layerMeta[item.key].labelField" @change="applyLabelField(item.key)">
                  <option value="">자동(첫 문자열 컬럼)</option>
                  <option v-for="f in (layerMeta[item.key]?.fields || [])" :key="f.name" :value="f.name">{{ f.name }} <span v-if="f.type">({{ f.type }})</span></option>
                </select>
              </div>
            </div>
          </div>

          <div style="margin-top:10px;">
            <strong>연결 규칙</strong>
            <div v-for="(r, idx) in linkRules" :key="r.id" style="border:1px solid #ddd;border-radius:8px;padding:8px;margin:8px 0;">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <select class="form-select form-select-sm" v-model="r.fromLayer" @change="onRuleLayerChange(r, 'from')">
                  <option value="">from 레이어</option>
                  <option v-for="opt in layerOptions" :key="opt.key" :value="opt.key">{{ opt.label }}</option>
                </select>
                <select class="form-select form-select-sm" v-model="r.toLayer" @change="onRuleLayerChange(r, 'to')">
                  <option value="">to 레이어</option>
                  <option v-for="opt in layerOptions" :key="opt.key" :value="opt.key">{{ opt.label }}</option>
                </select>
                <select class="form-select form-select-sm" v-model="r.fromField">
                  <option value="">from 필드</option>
                  <option v-for="f in (layerMeta[r.fromLayer]?.fields || [])" :key="f.name" :value="f.name">{{ f.name }}</option>
                </select>
                <select class="form-select form-select-sm" v-model="r.toField">
                  <option value="">to 필드</option>
                  <option v-for="f in (layerMeta[r.toLayer]?.fields || [])" :key="f.name" :value="f.name">{{ f.name }}</option>
                </select>
              </div>
              <div style="display:flex;gap:6px;align-items:center;margin-top:6px;">
                <select class="form-select form-select-sm" style="max-width:140px;" v-model="r.styleKey">
                  <option value="flow_green">flow_green</option>
                  <option value="flow_red">flow_red</option>
                </select>
                <button class="btn btn-sm btn-outline-primary" @click="refreshLinks()">연결 갱신</button>
                <button class="btn btn-sm btn-outline-danger" @click="removeRule(idx)">삭제</button>
              </div>
            </div>
            <button class="btn btn-sm btn-secondary" @click="addRule">+ 규칙 추가</button>
          </div>
        </div>

        <!-- 우측: 지도 -->
        <div id="map" style="flex:1;"></div>
      </div>
    </div>
  `,

  data() {
    return {
      map: null,
      checkboxGroups: LAYER_CATALOG.map(g => ({ label: g.group, items: g.items.map(it => ({ ...it, checked: false })) })),
      geojson: null,
      tempDir: null,
      detectedCRS: null,

      // 레이어 & 연결 레지스트리
      layerStore: new Map(), // key -> { layer, source }
      linkLayerStore: new Map(),
      layerMeta: {},         // key -> { fields:[{name,type}], labelField:string }

      // 연결 규칙
      ruleSeq: 1,
      linkRules: [],
    };
  },

  computed: {
    layerOptions() {
      // 로드된 레이어만 노출 (체크된 것만)
      const out = [];
      for (const [key, rec] of this.layerStore.entries()) {
        // 업로드 전용 키는 제외해도 됨
        out.push({ key, label: this.findItemLabelByKey(key) || key });
      }
      return out;
    },
  },

  mounted() {
    this.initMap();
  },

  methods: {
    // --------------------------
    // 지도 초기화 + hover 팝업
    // --------------------------
    initMap() {
      const base = new ol.layer.Tile({ source: new ol.source.OSM() });
      this.map = new ol.Map({ target: "map", layers: [base], view: new ol.View({ center: ol.proj.fromLonLat([127, 36.5]), zoom: 7 }) });

      // Hover 팝업 (속성 전체 보기)
      const overlayContainer = document.createElement('div');
      overlayContainer.style.cssText = 'position:absolute;background:#fff;border:1px solid #ccc;border-radius:8px;padding:8px;font-size:12px;pointer-events:none;max-width:280px;box-shadow:0 2px 8px rgba(0,0,0,.15);';
      const overlay = new ol.Overlay({ element: overlayContainer, offset: [10, 0], positioning: 'bottom-left' });
      this.map.addOverlay(overlay);

      this.map.on('pointermove', (evt) => {
        const pixel = evt.pixel;
        const features = [];
        this.map.forEachFeatureAtPixel(pixel, f => { features.push(f); });
        if (features.length) {
          const f = features[0];
          const props = { ...f.getProperties() };
          delete props.geometry;
          overlayContainer.innerHTML = Object.keys(props).length
            ? '<b>속성</b><br>' + Object.entries(props).map(([k,v]) => `${k}: ${v}`).join('<br>')
            : '(속성 없음)';
          overlay.setPosition(evt.coordinate);
        } else {
          overlay.setPosition(undefined);
        }
      });
    },

    // --------------------------
    // 체크박스 토글
    // --------------------------
    async onToggleLayer(item) {
      if (item.checked) {
        await this.loadCatalogLayer(item);
      } else {
        this.removeLayer(item.key);
      }
      this.refreshLinks();
    },

    removeLayer(key) {
      const rec = this.layerStore.get(key);
      if (rec) {
        this.map.removeLayer(rec.layer);
        this.layerStore.delete(key);
        delete this.layerMeta[key];
      }
      this.refreshLinks();
    },

    // --------------------------
    // 카탈로그 레이어 로더 (ZIP -> GeoJSON)
    // --------------------------
    async loadCatalogLayer(item) {
      try {
        const result = await window.ShapefileAPI.loadShapefileZip(item.zip);
        const geojson = result.geojson;
        const prjText = result.prjText;

        let detected = detectEpsgFromPrj(prjText) || "EPSG:5186";
        ensureProjDef(detected);

        for (const f of geojson.features || []) {
          if (f.properties) f.properties = cleanProps(f.properties);
        }

        const features = new ol.format.GeoJSON().readFeatures(geojson, { dataProjection: detected, featureProjection: "EPSG:3857" });
        const fields = this.inferFieldsFromFeatures(features);
        const autoLabel = this.pickAutoLabelField(fields);

        const source = new ol.source.Vector({ features });
        const layer  = new ol.layer.Vector({
          source,
          style: feat => {
            const labelField = this.layerMeta[item.key]?.labelField || autoLabel || "";
            const text = labelField ? (feat.get(labelField) || "") : "";
            return styleFactory(item.styleKey, String(text));
          },
        });

        this.map.addLayer(layer);
        this.layerStore.set(item.key, { layer, source });
        this.layerMeta[item.key] = { fields, labelField: item.labelField || "" };

        if (source.getFeatures().length > 0) {
          const extent = source.getExtent();
          if (!ol.extent.isEmpty(extent)) this.map.getView().fit(extent, { padding: [20,20,20,20], maxZoom: 14 });
        }
      } catch (e) {
        console.error(`❌ [${item.key}] 로딩 실패:`, e);
        alert(`${item.label} 레이어 로드 실패 (ZIP 경로/파일 확인)`);
        item.checked = false;
      }
    },

    // --------------------------
    // 업로드(수동) - 단일 ZIP
    // --------------------------
    async handleFile(event) {
      const file = event.target.files[0];
      if (!file || !file.name.endsWith(".zip")) { alert("ZIP 형식의 Shapefile만 지원됩니다."); return; }
      try {
        const result = await window.ShapefileAPI.loadShapefileZip(file.path);
        this.geojson = result.geojson;
        this.tempDir = result.tempDir;
        const prjText = result.prjText;

        let detectedCRS = detectEpsgFromPrj(prjText) || "EPSG:5186";
        ensureProjDef(detectedCRS);

        for (const f of (this.geojson.features || [])) {
          if (f.properties) f.properties = cleanProps(f.properties);
        }

        this.removeLayer("_uploaded");

        const parsedFeatures = new ol.format.GeoJSON().readFeatures(this.geojson, { dataProjection: detectedCRS, featureProjection: "EPSG:3857" });
        if (parsedFeatures.length === 0) { alert("GeoJSON 변환 실패: geometry 구조 확인"); return; }

        const fields = this.inferFieldsFromFeatures(parsedFeatures);
        const autoLabel = this.pickAutoLabelField(fields);
        const source = new ol.source.Vector({ features: parsedFeatures });
        const layer = new ol.layer.Vector({ source, style: f => styleFactory("river", autoLabel ? String(f.get(autoLabel) || "") : "") });

        this.map.addLayer(layer);
        this.layerStore.set("_uploaded", { layer, source });
        this.layerMeta["_uploaded"] = { fields, labelField: autoLabel || "" };

        const extent = source.getExtent();
        if (!ol.extent.isEmpty(extent)) this.map.getView().fit(extent, { padding: [20,20,20,20], maxZoom: 17 });
      } catch (err) {
        console.error("❌ Shapefile 로딩 오류:", err);
        alert("Shapefile 로드 실패. ZIP 파일 확인.");
      }
    },

    // --------------------------
    // DBF 필드 추론/선택
    // --------------------------
    inferFieldsFromFeatures(features) {
      // features[0] 의 properties 키를 기준으로 타입 추론
      const first = features[0];
      if (!first) return [];
      const props = { ...first.getProperties() };
      delete props.geometry;
      return Object.keys(props).map(k => ({ name: k, type: this.inferType(props[k]) }));
    },
    inferType(v) {
      if (v == null) return 'null';
      if (typeof v === 'number') return 'number';
      if (typeof v === 'string') return 'string';
      if (v instanceof Date) return 'date';
      return typeof v;
    },
    pickAutoLabelField(fields) {
      // 1순위: 문자열, 길이>0 인 필드
      const str = fields.find(f => f.type === 'string');
      return str?.name || '';
    },
    applyLabelField(layerKey) {
      const rec = this.layerStore.get(layerKey);
      if (!rec) return;
      const item = this.findItemByKey(layerKey);
      const labelField = this.layerMeta[layerKey]?.labelField || '';
      rec.layer.setStyle(feat => styleFactory(item?.styleKey || 'river', labelField ? String(feat.get(labelField) || '') : ''));
    },

    // --------------------------
    // 연결선 생성
    // --------------------------
    addRule() {
      this.linkRules.push({ id: this.ruleSeq++, fromLayer: '', fromField: '', toLayer: '', toField: '', styleKey: 'flow_green' });
    },
    removeRule(idx) {
      this.linkRules.splice(idx, 1);
      this.refreshLinks();
    },
    onRuleLayerChange(rule, dir) {
      // 레이어 바뀌면 필드 초기화
      if (dir === 'from') rule.fromField = '';
      else rule.toField = '';
    },
    buildIndex(layerKey, field) {
      const rec = this.layerStore.get(layerKey);
      if (!rec || !field) return new Map();
      const idx = new Map();
      for (const f of rec.source.getFeatures()) {
        const key = f.get(field);
        if (key == null || key === '') continue;
        // 동일 키에 여러 피처가 있을 수 있음 → 배열 보관
        const arr = idx.get(String(key));
        if (arr) arr.push(f); else idx.set(String(key), [f]);
      }
      return idx;
    },
    featureAnchorCoord(feature) {
      const g = feature.getGeometry();
      if (!g) return null;
      if (g.getType() === 'Point') return g.getCoordinates();
      return ol.extent.getCenter(g.getExtent());
    },

    refreshLinks() {
      // 기존 연결 레이어 제거
      for (const [, rec] of this.linkLayerStore) this.map.removeLayer(rec.layer);
      this.linkLayerStore.clear();

      // 규칙별 레이어 생성
      for (const r of this.linkRules) {
        if (!r.fromLayer || !r.toLayer || !r.fromField || !r.toField) continue;
        const fromIdx = this.buildIndex(r.fromLayer, r.fromField);
        const toIdx   = this.buildIndex(r.toLayer,   r.toField);

        const src = new ol.source.Vector();
        let any = false;
        for (const [key, fromArr] of fromIdx.entries()) {
          const toArr = toIdx.get(key);
          if (!toArr) continue;
          for (const f1 of fromArr) {
            for (const f2 of toArr) {
              const a = this.featureAnchorCoord(f1);
              const b = this.featureAnchorCoord(f2);
              if (!a || !b) continue;
              const lf = new ol.Feature({ geometry: new ol.geom.LineString([a, b]), start: a, end: b });
              src.addFeature(lf);
              any = true;
            }
          }
        }

        if (any) {
          const layer = new ol.layer.Vector({
            source: src,
            style: feat => makeArrowStyles(r.styleKey || 'flow_green', feat.get('start'), feat.get('end')),
          });
          this.map.addLayer(layer);
          this.linkLayerStore.set(`rule-${r.id}`, { layer, source: src });
        }
      }
    },

    // --------------------------
    // 헬퍼
    // --------------------------
    findItemByKey(key) {
      for (const g of this.checkboxGroups) {
        const f = g.items.find(x => x.key === key);
        if (f) return f;
      }
      return null;
    },
    findItemLabelByKey(key) {
      return this.findItemByKey(key)?.label || key;
    },
  },
};

// ===============================
// 6) 페이지 부팅
// ===============================
window.addEventListener('DOMContentLoaded', () => {
  new Vue({ el: '#app', components: { NetworkPage: window.NetworkPage } });
});
