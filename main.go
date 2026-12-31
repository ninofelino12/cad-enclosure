package main

import (
	"embed"
	"fmt"
	"io/fs"
	"net/http"
	"os"

	"cad-enclosure/server"
)

//go:embed public/*
var staticFS embed.FS

func loadEnv() { server.LoadEnv() }

func main() {
	loadEnv()
	apiHandler := server.NewHandler()

	sub, err := fs.Sub(staticFS, "public")
	if err != nil {
		fmt.Println("static fs error:", err)
		return
	}
	fileServer := http.FileServer(http.FS(sub))

	mux := http.NewServeMux()
	mux.Handle("/api/", apiHandler)
	// serve static
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			data, _ := staticFS.ReadFile("public/index.html")
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Write(data)
			return
		}
		if r.URL.Path == "/parts" || r.URL.Path == "/parts.html" {
			data, _ := staticFS.ReadFile("public/parts.html")
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Write(data)
			return
		}
		fileServer.ServeHTTP(w, r)
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	fmt.Println("CAD Enclosure server listening on :" + port)
	if err := http.ListenAndServe(":"+port, mux); err != nil {
		fmt.Println("server error:", err)
	}
}
