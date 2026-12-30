-- Patrol Sim vehicle database API — Lua. Port 8945.
-- Needs LuaSocket for HTTP: luarocks install luasocket ; lua server.lua
local db = dofile((arg and arg[0]:match("^(.*)/[^/]*$") or ".") .. "/vehicles.lua")

local function esc(s) return tostring(s):gsub('[%z\1-\31\\"]', function(c)
  return c == '"' and '\\"' or c == '\\' and '\\\\' or string.format('\\u%04x', c:byte()) end) end
local function arr(a) return "[" .. table.concat(a, ",") .. "]" end
local function vehicle_json(v)
  return string.format('{"id":"%s","name":"%s","dept":"%s","category":"%s","body":"%s",'
    .. '"primary":%s,"secondary":%s,"stripe":%s,"label":"%s","speed":%d,"handling":%d,'
    .. '"durability":%d,"cost":%d,"rank":"%s"}',
    esc(v.id), esc(v.name), v.dept, v.category, v.body, arr(v.primary),
    arr(v.secondary), arr(v.stripe), esc(v.label), v.speed, v.handling,
    v.durability, v.cost, esc(v.rank))
end
local function param(query, key)
  for k, v in (query or ""):gmatch("([^&=]+)=([^&=]*)") do
    if k == key then return v end
  end
end
local function route(path, query)
  if path == "/health" then
    return 200, string.format('{"ok":true,"service":"patrol-vehicles","language":"lua","vehicles":%d}', #db.vehicles)
  elseif path == "/vehicles" then
    local dept, cat, out = param(query, "dept"), param(query, "category"), {}
    for _, v in ipairs(db.vehicles) do
      if (not dept or v.dept == dept) and (not cat or v.category == cat) then
        out[#out + 1] = vehicle_json(v)
      end
    end
    return 200, '{"vehicles":[' .. table.concat(out, ",") .. ']}'
  elseif path == "/categories" then
    local out = {}
    for _, c in ipairs(db.categories) do
      out[#out + 1] = string.format('{"id":"%s","name":"%s"}', c.id, esc(c.name))
    end
    return 200, '{"categories":[' .. table.concat(out, ",") .. ']}'
  elseif path == "/departments" then
    local out = {}
    for _, d in ipairs(db.departments) do
      out[#out + 1] = string.format('{"id":"%s","name":"%s","colors":"%s"}', d.id, esc(d.name), esc(d.colors))
    end
    return 200, '{"departments":[' .. table.concat(out, ",") .. ']}'
  elseif path:sub(1, 10) == "/vehicles/" then
    local id = path:sub(11)
    for _, v in ipairs(db.vehicles) do
      if v.id == id then return 200, vehicle_json(v) end
    end
    return 404, '{"error":"vehicle not found"}'
  end
  return 404, '{"error":"not found","routes":["/health","/vehicles","/vehicles/:id","/categories","/departments"]}'
end

local ok, socket = pcall(require, "socket")
if not ok then
  print("LuaSocket not installed. Install: luarocks install luasocket")
  print("route() logic is ready; health:", (route("/health", "")))
  os.exit(1)
end
local port = tonumber(os.getenv("PORT")) or 8945
local server = assert(socket.bind("*", port))
print(string.format("patrol-vehicles lua :%d (%d vehicles)", port, #db.vehicles))
while true do
  local client = server:accept()
  client:settimeout(5)
  local line = client:receive()
  local target = line and line:match("^%S+%s+(%S+)") or "/"
  local path, query = target:match("^([^?]*)%??(.*)$")
  local status, body = route(path, query)
  client:send(string.format(
    "HTTP/1.1 %d %s\r\ncontent-type: application/json\r\naccess-control-allow-origin: *\r\ncontent-length: %d\r\nconnection: close\r\n\r\n%s",
    status, status == 200 and "OK" or "Not Found", #body, body))
  client:close()
end
