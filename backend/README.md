# Patrol Sim vehicle database backend

Same API in 5 languages. Data: `../vehicles.json` (12 vehicles, Sheriff green/white,
Police black/white, Motor Pool shared; categories sedan/suv/truck/van).
Go/Rust/Lua data files are generated from that JSON.

| Language | Run | Port |
|---|---|---|
| TypeScript | `node backend/typescript/server.ts` (Node 22+) | 8941 |
| Python | `python3 backend/python/server.py` | 8942 |
| Rust | `cd backend/rust && rustc -O main.rs -o patrol-vehicles && ./patrol-vehicles` | 8943 |
| Go | `cd backend/go && go run .` | 8944 |
| Lua | `luarocks install luasocket && lua backend/lua/server.lua` | 8945 |

Routes (all): `GET /health` · `GET /vehicles?dept=sheriff|police|motorpool&category=sedan|suv|truck|van`
· `GET /vehicles/:id` · `GET /categories` · `GET /departments`
