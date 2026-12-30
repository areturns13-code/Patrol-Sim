// Patrol Sim vehicle database API — Rust std only. Port 8943.
// Build: rustc -O main.rs -o patrol-vehicles && ./patrol-vehicles
mod vehicles;
use std::io::{Read, Write};
use std::net::TcpListener;
use vehicles::{Vehicle, CATEGORIES, DEPARTMENTS, VEHICLES};

fn arr(a: [f64; 3]) -> String { format!("[{},{},{}]", a[0], a[1], a[2]) }
fn vehicle_json(v: &Vehicle) -> String {
    format!("{{\"id\":\"{}\",\"name\":\"{}\",\"dept\":\"{}\",\"category\":\"{}\",\"body\":\"{}\",\"primary\":{},\"secondary\":{},\"stripe\":{},\"label\":\"{}\",\"speed\":{},\"handling\":{},\"durability\":{},\"cost\":{},\"rank\":\"{}\"}}",
        v.id, v.name, v.dept, v.category, v.body, arr(v.primary), arr(v.secondary),
        arr(v.stripe), v.label, v.speed, v.handling, v.durability, v.cost, v.rank)
}
fn param(query: &str, key: &str) -> Option<String> {
    query.split('&').find_map(|kv| {
        let (k, v) = kv.split_once('=')?;
        if k == key { Some(v.to_string()) } else { None }
    })
}
fn route(path: &str, query: &str) -> (u16, String) {
    match path {
        "/health" => (200, format!("{{\"ok\":true,\"service\":\"patrol-vehicles\",\"language\":\"rust\",\"vehicles\":{}}}", VEHICLES.len())),
        "/vehicles" => {
            let dept = param(query, "dept");
            let cat = param(query, "category");
            let list: Vec<String> = VEHICLES.iter()
                .filter(|v| dept.as_deref().map_or(true, |d| v.dept == d)
                    && cat.as_deref().map_or(true, |c| v.category == c))
                .map(vehicle_json).collect();
            (200, format!("{{\"vehicles\":[{}]}}", list.join(",")))
        }
        "/categories" => {
            let list: Vec<String> = CATEGORIES.iter()
                .map(|(id, name)| format!("{{\"id\":\"{}\",\"name\":\"{}\"}}", id, name)).collect();
            (200, format!("{{\"categories\":[{}]}}", list.join(",")))
        }
        "/departments" => {
            let list: Vec<String> = DEPARTMENTS.iter()
                .map(|(id, name, colors)| format!("{{\"id\":\"{}\",\"name\":\"{}\",\"colors\":\"{}\"}}", id, name, colors)).collect();
            (200, format!("{{\"departments\":[{}]}}", list.join(",")))
        }
        _ if path.starts_with("/vehicles/") => {
            let id = &path["/vehicles/".len()..];
            match VEHICLES.iter().find(|v| v.id == id) {
                Some(v) => (200, vehicle_json(v)),
                None => (404, "{\"error\":\"vehicle not found\"}".into()),
            }
        }
        _ => (404, "{\"error\":\"not found\",\"routes\":[\"/health\",\"/vehicles\",\"/vehicles/:id\",\"/categories\",\"/departments\"]}".into()),
    }
}
fn main() {
    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8943);
    let listener = TcpListener::bind(("0.0.0.0", port)).expect("bind");
    println!("patrol-vehicles rust :{} ({} vehicles)", port, VEHICLES.len());
    for stream in listener.incoming() {
        if let Ok(mut s) = stream {
            let mut buf = [0u8; 4096];
            let n = s.read(&mut buf).unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..n]);
            let target = req.split_whitespace().nth(1).unwrap_or("/");
            let (path, query) = target.split_once('?').unwrap_or((target, ""));
            let (status, body) = route(path, query);
            let reason = if status == 200 { "OK" } else { "Not Found" };
            let resp = format!("HTTP/1.1 {} {}\r\ncontent-type: application/json\r\naccess-control-allow-origin: *\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{}",
                status, reason, body.len(), body);
            let _ = s.write_all(resp.as_bytes());
        }
    }
}
