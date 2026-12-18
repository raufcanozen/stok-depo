/**
 * Önemli liste sorgularını yük altında ölçer: npm run perf:bench
 *
 * Çalışan bir API'ye (varsayılan http://localhost:3000) istek gönderir; veriyi değiştirmez,
 * yalnızca okuma (GET) yapar. API perf veritabanıyla başlatılmalıdır: npm run perf:api
 * Sonuçları Markdown tablosu olarak yazar; docs/08-performance.md'ye yapıştırılabilir.
 *
 * Seçenekler (ortam değişkeni): BENCH_URL, BENCH_SECONDS (varsayılan 10), BENCH_CONNECTIONS (varsayılan 10)
 */
import autocannon from 'autocannon';

const BASE = process.env.BENCH_URL ?? 'http://localhost:3000';
const DURATION = Number(process.env.BENCH_SECONDS ?? 10);
const CONNECTIONS = Number(process.env.BENCH_CONNECTIONS ?? 10);

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Ölçülen senaryolar: arayüzün en sık yaptığı veya en ağır sorgular */
const SCENARIOS = [
  { name: 'Ürün listesi (ilk sayfa)', path: '/api/products' },
  { name: 'Ürün araması (ad)', path: '/api/products?search=mouse' },
  { name: 'Ürün araması (SKU parçası)', path: '/api/products?search=01234' },
  { name: 'Kritik stoktaki ürünler', path: '/api/products?lowStock=true&sortBy=stock&order=asc' },
  { name: 'Ürünler fiyata göre, 50. sayfa', path: '/api/products?sortBy=price&order=asc&page=50' },
  { name: 'Bir ürünün hareket geçmişi', path: '/api/stock-movements?productId=1234' },
  { name: 'Son 14 günün çıkışları', path: `/api/stock-movements?type=OUT&startDate=${day(-13)}&endDate=${day(0)}` },
  { name: 'Hareket araması (ürün adı)', path: '/api/stock-movements?search=klavye' },
  { name: 'Bekleyen siparişler', path: '/api/purchase-orders?status=PENDING' },
  { name: 'Sipariş araması (tedarikçi adı)', path: '/api/purchase-orders?search=Tedarikçi 15' },
  { name: 'Kategori listesi (ürün sayılarıyla)', path: '/api/categories?limit=100' },
  { name: 'Depo listesi (ürün sayılarıyla)', path: '/api/warehouses?limit=100' },
  { name: 'Tedarikçi listesi (sipariş sayılarıyla)', path: '/api/suppliers?limit=100' },
  { name: 'Karşılaştırma: /auth/me', path: '/api/auth/me' },
];

async function login() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@stokdepo.com', password: 'Sifre123!' }),
  });
  if (!res.ok) throw new Error(`Giriş başarısız (${res.status}). API perf veritabanıyla mı çalışıyor?`);
  return (await res.json()).accessToken;
}

async function run(scenario, token) {
  const result = await autocannon({
    url: BASE + encodeURI(scenario.path),
    connections: CONNECTIONS,
    duration: DURATION,
    headers: { Authorization: `Bearer ${token}` },
  });
  return {
    name: scenario.name,
    rps: Math.round(result.requests.average),
    p50: result.latency.p50,
    p99: result.latency.p99,
    errors: result.non2xx + result.errors,
  };
}

const token = await login();
console.log(`${BASE} | ${DURATION} sn | ${CONNECTIONS} eşzamanlı bağlantı\n`);
console.log('| Senaryo | İstek/sn | Medyan (ms) | p99 (ms) | Hata |');
console.log('|---|--:|--:|--:|--:|');
for (const scenario of SCENARIOS) {
  // Tüm ölçüm 2 dakikadan kısa sürer; token (15 dakika) yeterli
  const r = await run(scenario, token);
  console.log(`| ${r.name} | ${r.rps} | ${r.p50} | ${r.p99} | ${r.errors} |`);
}
