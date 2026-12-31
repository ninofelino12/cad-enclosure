package handler

import (
	"net/http"

	"cad-enclosure/server"
)

var apiHandler = func() http.Handler {
	server.LoadEnv()
	return server.NewHandler()
}()

func Handler(w http.ResponseWriter, r *http.Request) {
	apiHandler.ServeHTTP(w, r)
}
