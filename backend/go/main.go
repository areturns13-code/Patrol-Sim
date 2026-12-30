// Patrol Sim vehicle database API — Go stdlib. Port 8944.
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
)

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("content-type", "application/json")
	w.Header().Set("access-control-allow-origin", "*")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}
func filter(dept, category string) []Vehicle {
	out := []Vehicle{}
	for _, v := range Vehicles {
		if (dept == "" || v.Dept == dept) && (category == "" || v.Category == category) {
			out = append(out, v)
		}
	}
	return out
}
func handler(w http.ResponseWriter, r *http.Request) {
	switch {
	case r.URL.Path == "/health":
		writeJSON(w, 200, map[string]any{"ok": true, "service": "patrol-vehicles",
			"language": "go", "vehicles": len(Vehicles)})
	case r.URL.Path == "/vehicles":
		writeJSON(w, 200, map[string]any{"vehicles": filter(
			r.URL.Query().Get("dept"), r.URL.Query().Get("category"))})
	case strings.HasPrefix(r.URL.Path, "/vehicles/"):
		id := strings.TrimPrefix(r.URL.Path, "/vehicles/")
		for _, v := range Vehicles {
			if v.ID == id {
				writeJSON(w, 200, v)
				return
			}
		}
		writeJSON(w, 404, map[string]string{"error": "vehicle not found"})
	case r.URL.Path == "/categories":
		writeJSON(w, 200, map[string]any{"categories": Categories})
	case r.URL.Path == "/departments":
		writeJSON(w, 200, map[string]any{"departments": Departments})
	default:
		writeJSON(w, 404, map[string]any{"error": "not found",
			"routes": []string{"/health", "/vehicles", "/vehicles/:id", "/categories", "/departments"}})
	}
}
func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8944"
	}
	fmt.Printf("patrol-vehicles go :%s (%d vehicles)\n", port, len(Vehicles))
	http.ListenAndServe(":"+port, http.HandlerFunc(handler))
}
