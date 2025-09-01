// CDN Loader - Common external resources
window.CDNLoader = {
    cdn: {
        vue: '../static/js/library/vue/vue.global.js',
        axios: '../static/js/library/axios/axios.min.js',
        openlayers: {
            css: '../static/css/openlayers/ol.css',
            js: '../static/js/library/openlayers/ol.js'
        },
        fontAwesome: '../static/css/fontawesome/all.min.css',
        bootstrap: {
            css: '../static/css/bootstrap/bootstrap.min.css',
            js: '../static/js/library/bootstrap/bootstrap.bundle.min.js'
        },
        tabulator: {
            css: '../static/css/tabulator/tabulator.min.css',
            js: '../static/js/library/tabulator/tabulator.min.js'
        },
        app: {
            common: '../static/js/common/common.js'
        },
    },

    // Load CSS
    loadCSS(url) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = url;
        document.head.appendChild(link);
    },

    // Load JS
    loadJS(url) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    },

    // Load all common CDNs
    async loadCommonCDNs() {
        // Load CSS files
        this.loadCSS(this.cdn.openlayers.css);
        this.loadCSS(this.cdn.fontAwesome);
        this.loadCSS(this.cdn.bootstrap.css);
        this.loadCSS(this.cdn.tabulator.css);

        // Load JS files in order
        try {
            await this.loadJS(this.cdn.vue);
            await this.loadJS(this.cdn.axios);
            await this.loadJS(this.cdn.openlayers.js);
            await this.loadJS(this.cdn.bootstrap.js);
            await this.loadJS(this.cdn.tabulator.js);
            await this.loadJS(this.cdn.app.common);
            console.log('All CDN resources loaded successfully');
        } catch (error) {
            console.error('Failed to load CDN resources:', error);
        }
    }
};