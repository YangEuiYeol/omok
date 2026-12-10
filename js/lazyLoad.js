// 필요할 때만 스크립트 파일을 불러옴 (같은 파일은 한 번만). 이 파일 주소에 붙은 ?v= 를 그대로 붙여 캐시를 맞춤
(function (root) {
  const O = root.Omok;
  const me = document.currentScript && document.currentScript.src;
  const ver = me && me.includes('?') ? me.slice(me.indexOf('?')) : '';
  const loading = {};

  O.loadScript = function (src) {
    if (!loading[src]) {
      loading[src] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src + ver;
        s.onload = () => resolve();
        s.onerror = () => { delete loading[src]; reject(new Error('load failed: ' + src)); };
        document.head.appendChild(s);
      });
    }
    return loading[src];
  };
})(self);
