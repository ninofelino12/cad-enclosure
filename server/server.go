package server

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"

	_ "github.com/lib/pq"
)

type Board struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	Family      string  `json:"family"`
	Width       float64 `json:"width"`
	Height      float64 `json:"height"`
	Thickness   float64 `json:"thickness"`
	MountHoles  []Hole  `json:"mountHoles"`
	USBCutout   *Cutout `json:"usbCutout,omitempty"`
	AntennaKeep float64 `json:"antennaKeep"`
}

type Hole struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	D float64 `json:"d"`
}

type Cutout struct {
	Side   string  `json:"side"`
	Offset float64 `json:"offset"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

type Enclosure struct {
	BoardID      string  `json:"boardId"`
	Wall         float64 `json:"wall"`
	Clearance    float64 `json:"clearance"`
	CornerRadius float64 `json:"cornerRadius"`
	LidHeight    float64 `json:"lidHeight"`
	BaseHeight   float64 `json:"baseHeight"`
	VentSlots    bool    `json:"ventSlots"`
}

type Part struct {
	ID     int     `json:"id"`
	Name   string  `json:"name"`
	Kind   string  `json:"kind"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
	Thick  float64 `json:"thick"`
	Color  string  `json:"color"`
}

type PlacedPart struct {
	PartID int     `json:"partId"`
	Name   string  `json:"name"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Rot    float64 `json:"rot"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
	Color  string  `json:"color"`
}

type Design struct {
	ID           int          `json:"id"`
	Name         string       `json:"name"`
	BoardID      string       `json:"boardId"`
	Wall         float64      `json:"wall"`
	Clearance    float64      `json:"clearance"`
	CornerRadius float64      `json:"cornerRadius"`
	BaseHeight   float64      `json:"baseHeight"`
	LidHeight    float64      `json:"lidHeight"`
	VentSlots    bool         `json:"ventSlots"`
	Parts        []PlacedPart `json:"parts"`
	CreatedAt    string       `json:"createdAt"`
}

var boards = []Board{
	{ID: "esp32-devkit-v1", Name: "ESP32 DevKit V1 (30-pin)", Family: "esp32", Width: 25.5, Height: 51.5, Thickness: 1.6,
		MountHoles: []Hole{{X: -10, Y: -22, D: 3.2}, {X: 10, Y: -22, D: 3.2}, {X: -10, Y: 22, D: 3.2}, {X: 10, Y: 22, D: 3.2}},
		USBCutout:  &Cutout{Side: "bottom", Offset: 0, Width: 12, Height: 8}, AntennaKeep: 5},
	{ID: "esp32-s3-devkitc", Name: "ESP32-S3-DevKitC-1", Family: "esp32", Width: 27.9, Height: 68.0, Thickness: 1.6,
		MountHoles: []Hole{{X: -11, Y: -30, D: 3.2}, {X: 11, Y: -30, D: 3.2}, {X: -11, Y: 30, D: 3.2}, {X: 11, Y: 30, D: 3.2}},
		USBCutout:  &Cutout{Side: "bottom", Offset: 0, Width: 12, Height: 8}, AntennaKeep: 6},
	{ID: "esp32-c3-supermini", Name: "ESP32-C3 SuperMini", Family: "esp32", Width: 18.0, Height: 22.5, Thickness: 1.6,
		MountHoles: []Hole{}, USBCutout: &Cutout{Side: "bottom", Offset: 0, Width: 9, Height: 6}, AntennaKeep: 4},
	{ID: "esp8266-nodemcu", Name: "NodeMCU ESP8266 (Amica)", Family: "esp8266", Width: 25.5, Height: 48.5, Thickness: 1.6,
		MountHoles: []Hole{{X: -10, Y: -20, D: 3.2}, {X: 10, Y: -20, D: 3.2}, {X: -10, Y: 20, D: 3.2}, {X: 10, Y: 20, D: 3.2}},
		USBCutout:  &Cutout{Side: "bottom", Offset: 0, Width: 12, Height: 8}, AntennaKeep: 5},
	{ID: "wemos-d1-mini", Name: "Wemos D1 Mini (ESP8266)", Family: "esp8266", Width: 25.0, Height: 34.0, Thickness: 1.6,
		MountHoles: []Hole{{X: -9, Y: -14, D: 3.0}, {X: 9, Y: -14, D: 3.0}, {X: -9, Y: 14, D: 3.0}, {X: 9, Y: 14, D: 3.0}},
		USBCutout:  &Cutout{Side: "bottom", Offset: 0, Width: 9, Height: 6}, AntennaKeep: 4},
	{ID: "esp8266-01", Name: "ESP-01 (ESP8266)", Family: "esp8266", Width: 14.0, Height: 25.0, Thickness: 1.6,
		MountHoles: []Hole{}, USBCutout: nil, AntennaKeep: 3},
	{ID: "esp32-cam", Name: "ESP32-CAM (AI Thinker)", Family: "esp32", Width: 27.0, Height: 40.5, Thickness: 1.6,
		MountHoles: []Hole{{X: -11, Y: -17, D: 3.0}, {X: 11, Y: -17, D: 3.0}, {X: -11, Y: 17, D: 3.0}, {X: 11, Y: 17, D: 3.0}},
		USBCutout:  nil, AntennaKeep: 5},
	{ID: "arduino-uno", Name: "Arduino Uno R3 (support board)", Family: "support", Width: 53.4, Height: 68.6, Thickness: 1.6,
		MountHoles: []Hole{{X: -24, Y: -31, D: 3.2}, {X: 24, Y: -31, D: 3.2}, {X: -24, Y: 31, D: 3.2}, {X: 24, Y: 31, D: 3.2}},
		USBCutout:  &Cutout{Side: "left", Offset: 0, Width: 12, Height: 11}, AntennaKeep: 0},
	{ID: "raspi-pico", Name: "Raspberry Pi Pico (support)", Family: "support", Width: 21.0, Height: 51.0, Thickness: 1.6,
		MountHoles: []Hole{{X: 0, Y: -22, D: 2.5}, {X: 0, Y: 22, D: 2.5}},
		USBCutout:  &Cutout{Side: "top", Offset: 0, Width: 9, Height: 5}, AntennaKeep: 0},
}

var db *sql.DB
var dbOnce sync.Once

func findBoard(id string) *Board {
	for i := range boards {
		if boards[i].ID == id {
			return &boards[i]
		}
	}
	return nil
}

func initDB() {
	dbOnce.Do(func() {
		url := os.Getenv("DATABASE_URL")
		if url == "" {
			fmt.Println("DATABASE_URL not set; persistence disabled")
			return
		}
		var err error
		db, err = sql.Open("postgres", url)
		if err != nil {
			fmt.Println("db open error:", err)
			return
		}
		if err = db.Ping(); err != nil {
			fmt.Println("db ping error:", err)
			db = nil
			return
		}
		stmts := []string{
			`CREATE TABLE IF NOT EXISTS parts (
				id SERIAL PRIMARY KEY,
				name TEXT NOT NULL,
				kind TEXT NOT NULL DEFAULT 'component',
				width DOUBLE PRECISION NOT NULL,
				height DOUBLE PRECISION NOT NULL,
				thick DOUBLE PRECISION NOT NULL DEFAULT 1.6,
				color TEXT NOT NULL DEFAULT '#a6e3a1'
			)`,
			`CREATE TABLE IF NOT EXISTS designs (
				id SERIAL PRIMARY KEY,
				name TEXT NOT NULL,
				board_id TEXT NOT NULL,
				wall DOUBLE PRECISION NOT NULL,
				clearance DOUBLE PRECISION NOT NULL,
				corner_radius DOUBLE PRECISION NOT NULL,
				base_height DOUBLE PRECISION NOT NULL,
				lid_height DOUBLE PRECISION NOT NULL,
				vent_slots BOOLEAN NOT NULL DEFAULT TRUE,
				parts JSONB NOT NULL DEFAULT '[]'::jsonb,
				created_at TIMESTAMP NOT NULL DEFAULT NOW()
			)`,
			`CREATE TABLE IF NOT EXISTS boards (
				id TEXT PRIMARY KEY,
				name TEXT NOT NULL,
				family TEXT NOT NULL,
				width DOUBLE PRECISION NOT NULL,
				height DOUBLE PRECISION NOT NULL,
				thickness DOUBLE PRECISION NOT NULL,
				mount_holes JSONB NOT NULL DEFAULT '[]'::jsonb,
				usb_cutout JSONB,
				antenna_keep DOUBLE PRECISION NOT NULL DEFAULT 0
			)`,
		}
		for _, s := range stmts {
			if _, err := db.Exec(s); err != nil {
				fmt.Println("schema error:", err)
			}
		}
		var n int
		db.QueryRow("SELECT COUNT(*) FROM parts").Scan(&n)
		if n == 0 {
			seeds := []Part{
				{Name: "LiPo Battery 18650", Kind: "battery", Width: 18.6, Height: 65.0, Thick: 18.6, Color: "#f9e2af"},
				{Name: "LiPo Battery 103450", Kind: "battery", Width: 34.0, Height: 50.0, Thick: 10.0, Color: "#f9e2af"},
				{Name: "OLED 0.96in", Kind: "display", Width: 27.0, Height: 27.0, Thick: 4.0, Color: "#89dceb"},
				{Name: "BME280 module", Kind: "sensor", Width: 15.0, Height: 11.0, Thick: 3.0, Color: "#cba6f7"},
				{Name: "USB-C breakout", Kind: "connector", Width: 16.0, Height: 8.0, Thick: 3.0, Color: "#fab387"},
				{Name: "Slide switch", Kind: "switch", Width: 12.0, Height: 6.0, Thick: 6.0, Color: "#f38ba8"},
			}
			for _, p := range seeds {
				db.Exec("INSERT INTO parts (name,kind,width,height,thick,color) VALUES ($1,$2,$3,$4,$5,$6)",
					p.Name, p.Kind, p.Width, p.Height, p.Thick, p.Color)
			}
		}
		// seed boards if empty
	var bn int
	db.QueryRow("SELECT COUNT(*) FROM boards").Scan(&bn)
	if bn == 0 {
		for _, b := range boards {
			mh, _ := json.Marshal(b.MountHoles)
			var uc interface{}
			if b.USBCutout != nil {
				u, _ := json.Marshal(b.USBCutout)
				uc = string(u)
			}
			if _, err := db.Exec("INSERT INTO boards (id,name,family,width,height,thickness,mount_holes,usb_cutout,antenna_keep) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
				b.ID, b.Name, b.Family, b.Width, b.Height, b.Thickness, string(mh), uc, b.AntennaKeep); err != nil {
			fmt.Println("board seed error:", b.ID, err)
		}
		}
	}
	// load boards from db
	rows, err := db.Query("SELECT id,name,family,width,height,thickness,mount_holes,usb_cutout,antenna_keep FROM boards ORDER BY id")
	if err == nil {
		defer rows.Close()
		loaded := []Board{}
		for rows.Next() {
			var b Board
			var mh []byte
			var uc sql.NullString
			rows.Scan(&b.ID, &b.Name, &b.Family, &b.Width, &b.Height, &b.Thickness, &mh, &uc, &b.AntennaKeep)
			json.Unmarshal(mh, &b.MountHoles)
			if uc.Valid && uc.String != "" {
				var c Cutout
				json.Unmarshal([]byte(uc.String), &c)
				b.USBCutout = &c
			}
			loaded = append(loaded, b)
		}
		if len(loaded) > 0 {
			boards = loaded
		}
	}
	fmt.Println("Neon/Postgres connected")
	})
}

func LoadEnv() {
	data, err := os.ReadFile(".env")
	if err != nil {
		return
	}
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, "=", 2)
		if len(parts) != 2 {
			continue
		}
		key := strings.TrimSpace(parts[0])
		val := strings.TrimSpace(parts[1])
		if os.Getenv(key) == "" {
			os.Setenv(key, val)
		}
	}
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

func max(a, b float64) float64 {
	if a > b {
		return a
	}
	return b
}

// NewHandler builds the HTTP handler with all API routes registered.
func NewHandler() http.Handler {
	initDB()
	mux := http.NewServeMux()

	mux.HandleFunc("/api/boards", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, boards)
	})

	mux.HandleFunc("/api/enclosure", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var e Enclosure
		if err := json.NewDecoder(r.Body).Decode(&e); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		b := findBoard(e.BoardID)
		if b == nil {
			http.Error(w, "unknown board", http.StatusBadRequest)
			return
		}
		outerW := b.Width + 2*e.Clearance + 2*e.Wall
		outerH := b.Height + 2*e.Clearance + 2*e.Wall
		innerW := b.Width + 2*e.Clearance
		innerH := b.Height + 2*e.Clearance
		resp := map[string]any{
			"board":     b,
			"enclosure": e,
			"outer":     map[string]float64{"w": outerW, "h": outerH},
			"inner":     map[string]float64{"w": innerW, "h": innerH},
			"holes":     b.MountHoles,
		}
		writeJSON(w, resp)
	})

	mux.HandleFunc("/api/export/svg", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		boardID := q.Get("board")
		wall, _ := strconv.ParseFloat(q.Get("wall"), 64)
		clr, _ := strconv.ParseFloat(q.Get("clearance"), 64)
		cr, _ := strconv.ParseFloat(q.Get("cr"), 64)
		if wall == 0 {
			wall = 2
		}
		if clr == 0 {
			clr = 1.5
		}
		b := findBoard(boardID)
		if b == nil {
			http.Error(w, "unknown board", http.StatusBadRequest)
			return
		}
		outerW := b.Width + 2*clr + 2*wall
		outerH := b.Height + 2*clr + 2*wall
		innerW := b.Width + 2*clr
		innerH := b.Height + 2*clr
		pad := 10.0
		svg := fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" width="%.1fmm" height="%.1fmm" viewBox="%.2f %.2f %.2f %.2f">`,
			outerW+2*pad, outerH+2*pad, -pad, -pad, outerW+2*pad, outerH+2*pad)
		svg += fmt.Sprintf(`<rect x="0" y="0" width="%.2f" height="%.2f" rx="%.2f" fill="none" stroke="black" stroke-width="0.5"/>`,
			outerW, outerH, cr)
		svg += fmt.Sprintf(`<rect x="%.2f" y="%.2f" width="%.2f" height="%.2f" rx="%.2f" fill="none" stroke="gray" stroke-width="0.3" stroke-dasharray="2,1"/>`,
			wall, wall, innerW, innerH, max(cr-wall, 0))
		bx := wall + clr
		by := wall + clr
		svg += fmt.Sprintf(`<rect x="%.2f" y="%.2f" width="%.2f" height="%.2f" fill="none" stroke="blue" stroke-width="0.3"/>`,
			bx, by, b.Width, b.Height)
		for _, h := range b.MountHoles {
			cx := bx + b.Width/2 + h.X
			cy := by + b.Height/2 + h.Y
			svg += fmt.Sprintf(`<circle cx="%.2f" cy="%.2f" r="%.2f" fill="none" stroke="red" stroke-width="0.3"/>`, cx, cy, h.D/2)
		}
		if b.USBCutout != nil {
			c := b.USBCutout
			var rx, ry, rw, rh float64
			switch c.Side {
			case "bottom":
				rx = bx + b.Width/2 - c.Width/2 + c.Offset
				ry = by + b.Height - 1
				rw = c.Width
				rh = c.Height + 2
			case "top":
				rx = bx + b.Width/2 - c.Width/2 + c.Offset
				ry = by - c.Height - 1
				rw = c.Width
				rh = c.Height + 2
			case "left":
				rx = bx - c.Height - 1
				ry = by + b.Height/2 - c.Width/2 + c.Offset
				rw = c.Height + 2
				rh = c.Width
			case "right":
				rx = bx + b.Width - 1
				ry = by + b.Height/2 - c.Width/2 + c.Offset
				rw = c.Height + 2
				rh = c.Width
			}
			svg += fmt.Sprintf(`<rect x="%.2f" y="%.2f" width="%.2f" height="%.2f" fill="none" stroke="orange" stroke-width="0.3"/>`, rx, ry, rw, rh)
		}
		svg += `</svg>`
		w.Header().Set("Content-Type", "image/svg+xml")
		w.Header().Set("Content-Disposition", "attachment; filename=enclosure.svg")
		fmt.Fprint(w, svg)
	})

	mux.HandleFunc("/api/parts", func(w http.ResponseWriter, r *http.Request) {
		if db == nil {
			http.Error(w, "database not configured", http.StatusServiceUnavailable)
			return
		}
		switch r.Method {
		case http.MethodGet:
			rows, err := db.Query("SELECT id,name,kind,width,height,thick,color FROM parts ORDER BY id")
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			defer rows.Close()
			out := []Part{}
			for rows.Next() {
				var p Part
				rows.Scan(&p.ID, &p.Name, &p.Kind, &p.Width, &p.Height, &p.Thick, &p.Color)
				out = append(out, p)
			}
			writeJSON(w, out)
		case http.MethodPost:
			var p Part
			if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
				http.Error(w, err.Error(), 400)
				return
			}
			if p.Color == "" {
				p.Color = "#a6e3a1"
			}
			if p.Kind == "" {
				p.Kind = "component"
			}
			err := db.QueryRow("INSERT INTO parts (name,kind,width,height,thick,color) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
				p.Name, p.Kind, p.Width, p.Height, p.Thick, p.Color).Scan(&p.ID)
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			writeJSON(w, p)
		default:
			http.Error(w, "method not allowed", 405)
		}
	})

	mux.HandleFunc("/api/parts/", func(w http.ResponseWriter, r *http.Request) {
		if db == nil {
			http.Error(w, "database not configured", 503)
			return
		}
		idStr := strings.TrimPrefix(r.URL.Path, "/api/parts/")
		id, err := strconv.Atoi(idStr)
		if err != nil {
			http.Error(w, "bad id", 400)
			return
		}
		if r.Method == http.MethodDelete {
			db.Exec("DELETE FROM parts WHERE id=$1", id)
			w.WriteHeader(204)
			return
		}
		http.Error(w, "method not allowed", 405)
	})

	mux.HandleFunc("/api/designs", func(w http.ResponseWriter, r *http.Request) {
		if db == nil {
			http.Error(w, "database not configured", 503)
			return
		}
		switch r.Method {
		case http.MethodGet:
			rows, err := db.Query("SELECT id,name,board_id,wall,clearance,corner_radius,base_height,lid_height,vent_slots,parts,created_at FROM designs ORDER BY id DESC")
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			defer rows.Close()
			out := []Design{}
			for rows.Next() {
				var d Design
				var partsJSON []byte
				var created interface{}
				rows.Scan(&d.ID, &d.Name, &d.BoardID, &d.Wall, &d.Clearance, &d.CornerRadius, &d.BaseHeight, &d.LidHeight, &d.VentSlots, &partsJSON, &created)
				json.Unmarshal(partsJSON, &d.Parts)
				if created != nil {
					d.CreatedAt = fmt.Sprintf("%v", created)
				}
				out = append(out, d)
			}
			writeJSON(w, out)
		case http.MethodPost:
			var d Design
			if err := json.NewDecoder(r.Body).Decode(&d); err != nil {
				http.Error(w, err.Error(), 400)
				return
			}
			if d.Parts == nil {
				d.Parts = []PlacedPart{}
			}
			pj, _ := json.Marshal(d.Parts)
			err := db.QueryRow(`INSERT INTO designs (name,board_id,wall,clearance,corner_radius,base_height,lid_height,vent_slots,parts)
				VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,created_at`,
				d.Name, d.BoardID, d.Wall, d.Clearance, d.CornerRadius, d.BaseHeight, d.LidHeight, d.VentSlots, string(pj)).
				Scan(&d.ID, &d.CreatedAt)
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			writeJSON(w, d)
		default:
			http.Error(w, "method not allowed", 405)
		}
	})

	return mux
}
