// Patrol Sim vehicle database API — TypeScript (Node 22+, type-stripping). Port 8941.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export interface Vehicle {
  id: string; name: string; dept: string; category: string; body: string;
  primary: number[]; secondary: number[]; stripe: number[]; label: string;
  speed: number; handling: number; durability: number; cost: number; rank: string;
}
export interface VehicleDb {
  categories: { id: string; name: string }[];
  departments: { id: string; name: string; colors: string }[];
  vehicles: Vehicle[];
}
const here = dirname(fileURLToPath(import.meta.url));
export function loadDb(path: string = process.env.VEHICLES_JSON || join(here, '..', '..', 'vehicles.json')): VehicleDb {
  return JSON.parse(readFileSync(path, 'utf8')) as VehicleDb;
}
export function filterVehicles(db: VehicleDb, dept?: string | null, category?: string | null): Vehicle[] {
  return db.vehicles.filter(v =>
    (!dept || v.dept === dept) && (!category || v.category === category));
}
export function route(db: VehicleDb, url: URL): { status: number; body: unknown } {
  if (url.pathname === '/health')
    return { status: 200, body: { ok: true, service: 'patrol-vehicles', language: 'typescript', vehicles: db.vehicles.length } };
  if (url.pathname === '/vehicles')
    return { status: 200, body: { vehicles: filterVehicles(db, url.searchParams.get('dept'), url.searchParams.get('category')) } };
  if (url.pathname.startsWith('/vehicles/')) {
    const v = db.vehicles.find(x => x.id === url.pathname.slice(10));
    return v ? { status: 200, body: v } : { status: 404, body: { error: 'vehicle not found' } };
  }
  if (url.pathname === '/categories') return { status: 200, body: { categories: db.categories } };
  if (url.pathname === '/departments') return { status: 200, body: { departments: db.departments } };
  return { status: 404, body: { error: 'not found', routes: ['/health', '/vehicles', '/vehicles/:id', '/categories', '/departments'] } };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = loadDb();
  const port = Number(process.env.PORT || 8941);
  createServer((req, res) => {
    const { status, body } = route(db, new URL(req.url || '/', 'http://localhost'));
    res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify(body));
  }).listen(port, () => console.log(`patrol-vehicles typescript :${port} (${db.vehicles.length} vehicles)`));
}
