const $ = s => document.querySelector(s);
const ICON = {clear: '☀️', cloud: '☁️', rain: '🌧️', snow: '❄️', storm: '⛈️'};
let place = {name: 'Pune, India', lat: 18.5204, lon: 73.8567};
let tz = 'Asia/Kolkata';

// Open-Meteo weather code -> [kind, label]
const KIND = c =>
  c <= 2 ? ['clear', c ? 'Partly cloudy' : 'Clear sky'] :
  c == 3 ? ['cloud', 'Overcast'] :
  c <= 48 ? ['cloud', 'Fog'] :
  c <= 57 ? ['rain', 'Drizzle'] :
  c <= 67 ? ['rain', 'Rain'] :
  c <= 77 ? ['snow', 'Snow'] :
  c <= 82 ? ['rain', 'Rain showers'] :
  c <= 86 ? ['snow', 'Snow showers'] : ['storm', 'Thunderstorm'];

/* ---------- 3D scene ---------- */
const renderer = new THREE.WebGLRenderer({canvas: $('#scene'), antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, .1, 100);
camera.position.z = 13;
scene.add(new THREE.AmbientLight(0xffffff, .6));
const key = new THREE.DirectionalLight(0xffffff, .9);
key.position.set(4, 5, 6);
scene.add(key);
const flash = new THREE.PointLight(0x9fb4ff, 0, 40);
flash.position.set(0, 3, 4);
scene.add(flash);

const world = new THREE.Group();
scene.add(world);

const sun = new THREE.Group();
sun.add(new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 32), new THREE.MeshBasicMaterial({color: 0xffb347})));
[2.3, 3].forEach((r, i) => {
  const t = new THREE.Mesh(new THREE.TorusGeometry(r, .025, 8, 80),
    new THREE.MeshBasicMaterial({color: 0xffd08a, transparent: true, opacity: .6 - i * .25}));
  t.rotation.x = 1 + i * .5;
  sun.add(t);
});
const moon = new THREE.Mesh(new THREE.SphereGeometry(1.3, 32, 32),
  new THREE.MeshStandardMaterial({color: 0xdcd8f5, roughness: 1}));

const cloudMat = new THREE.MeshStandardMaterial({color: 0xffffff, flatShading: true, roughness: 1});
const clouds = new THREE.Group();
for (let i = 0; i < 3; i++) {
  const c = new THREE.Group();
  for (let j = 0; j < 5; j++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.6 + Math.random() * .45, 1), cloudMat);
    m.position.set(j * .75 - 1.5, Math.sin(j * 1.3) * .3, Math.random() * .5);
    c.add(m);
  }
  c.position.set(-1.5 + i * 1.8, -1.4 + i * 1.2, i * .8 - 1);
  clouds.add(c);
}
world.add(sun, moon, clouds);

function drops(n, color, size) {
  const a = new Float32Array(n * 3).map((_, i) => (Math.random() - .5) * [16, 12, 8][i % 3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({color, size, transparent: true, opacity: .8}));
}
const rain = drops(500, 0x9fb4ff, .05);
const snow = drops(350, 0xffffff, .09);
scene.add(rain, snow);

function fall(p, v, sway, t) {
  const a = p.geometry.attributes.position.array;
  for (let i = 1; i < a.length; i += 3) {
    a[i] -= v;
    if (sway) a[i - 1] += Math.sin(t + i) * .004;
    if (a[i] < -6) a[i] = 6;
  }
  p.geometry.attributes.position.needsUpdate = true;
}

let kind = 'clear', mx = 0, my = 0, wide = true;
function applyWeather(code, day) {
  kind = KIND(code)[0];
  sun.visible = day && kind == 'clear';
  moon.visible = !day && kind == 'clear';
  clouds.visible = kind != 'clear' || code > 0;
  cloudMat.color.set(kind == 'storm' ? 0x4a4668 : kind == 'rain' ? 0x8a87a8 : kind == 'snow' ? 0xe8e6ff : 0xffffff);
  rain.visible = kind == 'rain' || kind == 'storm';
  snow.visible = kind == 'snow';
  document.body.dataset.sky = (day ? 'day-' : 'night-') + kind;
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  wide = innerWidth > 760;
  world.position.x = wide ? Math.min(4, camera.aspect * 2.2) : 0;
  world.position.y = wide ? 0 : 3.2;
}
addEventListener('resize', resize);
addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
resize();

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
(function loop(ms) {
  const t = ms / 1000;
  if (!calm) {
    sun.rotation.y = t * .4; sun.rotation.z = t * .2;
    moon.rotation.y = t * .1;
    clouds.children.forEach((c, i) => c.position.x += Math.sin(t * .4 + i) * .002);
    fall(rain, .18, false, t);
    fall(snow, .03, true, t);
    flash.intensity = kind == 'storm' && Math.random() < .015 ? 6 : flash.intensity * .85;
    world.rotation.y += (mx * .5 - world.rotation.y) * .05;
    world.rotation.x += (my * .3 - world.rotation.x) * .05;
    world.position.y += (Math.sin(t) * .12 - (world.position.y - (wide ? 0 : 3.2))) * .02;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
})(0);

/* ---------- Weather API ---------- */
async function load() {
  $('#status').textContent = 'Updating…';
  try {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat + '&longitude=' + place.lon +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,surface_pressure,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5';
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    render(await res.json());
    $('#status').textContent = 'Updated ' + new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}) + ', refreshes every 5 minutes';
  } catch (e) {
    $('#status').textContent = 'Could not load weather. Check your internet connection and try again.';
  }
}

function render(d) {
  const c = d.current;
  tz = d.timezone;
  $('#place').textContent = place.name;
  $('#temp').textContent = Math.round(c.temperature_2m) + '°';
  $('#cond').textContent = KIND(c.weather_code)[1];
  $('#feels').textContent = Math.round(c.apparent_temperature) + '°C';
  $('#hum').textContent = c.relative_humidity_2m + '%';
  $('#wind').textContent = Math.round(c.wind_speed_10m) + ' km/h';
  $('#pres').textContent = Math.round(c.surface_pressure) + ' hPa';
  applyWeather(c.weather_code, !!c.is_day);
  $('#forecast').innerHTML = d.daily.time.map((day, i) =>
    '<div>' + new Date(day + 'T12:00').toLocaleDateString('en', {weekday: 'short'}) +
    '<i>' + ICON[KIND(d.daily.weather_code[i])[0]] + '</i>' +
    Math.round(d.daily.temperature_2m_max[i]) + '° / ' + Math.round(d.daily.temperature_2m_min[i]) + '°</div>').join('');
}

/* ---------- Search, location, clock ---------- */
$('#search').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (!q) return;
  try {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(q));
    const hit = (await r.json()).results?.[0];
    if (!hit) { $('#status').textContent = 'City not found. Try another spelling.'; return; }
    place = {name: hit.name + ', ' + hit.country, lat: hit.latitude, lon: hit.longitude};
    load();
  } catch (err) {
    $('#status').textContent = 'Search failed. Check your internet connection.';
  }
});
$('#locate').addEventListener('click', () => {
  navigator.geolocation?.getCurrentPosition(p => {
    place = {name: 'Your location', lat: p.coords.latitude, lon: p.coords.longitude};
    load();
  }, () => { $('#status').textContent = 'Location permission was denied.'; });
});
setInterval(() => {
  $('#clock').textContent = new Date().toLocaleString('en-IN', {timeZone: tz, weekday: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit'});
}, 1000);

load();
setInterval(load, 5 * 60 * 1000);
