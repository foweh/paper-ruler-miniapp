Component({
  properties: {
    active: { type: String, value: 'home' },
  },
  data: {
    items: [
      { key: 'home', label: '首页', glyph: '⌂', url: '/pages/home/index' },
      { key: 'schools', label: '学校', glyph: '▤', url: '/pages/schools/index' },
      { key: 'mine', label: '我的', glyph: '◍', url: '/pages/mine/index' },
    ],
  },
  methods: {
    go(event) {
      const { key, url } = event.currentTarget.dataset;
      if (key === this.data.active) return;
      wx.reLaunch({ url });
    },
  },
});