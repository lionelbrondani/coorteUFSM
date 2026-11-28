// Localização do exame. Nunca lança: erro, negação ou demora viram null.
export function capturarLocalizacao(geo = globalThis.navigator && globalThis.navigator.geolocation, timeoutMs = 15000) {
  return new Promise(resolve => {
    if (!geo || typeof geo.getCurrentPosition !== 'function') return resolve(null);
    let feito = false;
    const fim = valor => {
      if (feito) return;
      feito = true;
      clearTimeout(timer);
      resolve(valor);
    };
    const timer = setTimeout(() => fim(null), timeoutMs);
    try {
      geo.getCurrentPosition(
        pos => fim({ lat: pos.coords.latitude, lng: pos.coords.longitude, precisao: pos.coords.accuracy }),
        () => fim(null),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
      );
    } catch {
      fim(null);
    }
  });
}
