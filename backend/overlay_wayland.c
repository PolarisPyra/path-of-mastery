// Build with ./build-wayland.sh
#include <gtk4-layer-shell.h>
#include <stdio.h>
#include <webkit/webkit.h>

static GMainLoop *loop;
static void resize_hud(WebKitWebView *view, GParamSpec *spec,
                       GtkWindow *window) {
  const char *title = webkit_web_view_get_title(view);
  if (!title)
    return;
  if (g_str_equal(title, "poa:quit")) {
    g_main_loop_quit(loop);
    return;
  }
  char mode[12];
  double opacity;
  if (sscanf(title, "poa:%11[a-z]:%lf", mode, &opacity) != 2)
    return;
  gboolean mini = g_str_equal(mode, "mini"),
           drawer = g_str_equal(mode, "drawer");
  if (!mini && !drawer && !g_str_equal(mode, "compare"))
    return;
  gtk_window_set_default_size(window,
                              mini     ? 340
                              : drawer ? 450
                                       : 430,
                              mini     ? 38
                              : drawer ? 660
                                       : 460);
  gtk_widget_set_opacity(GTK_WIDGET(window), CLAMP(opacity, 0.4, 1.0));
  g_message("HUD %s", mode);
}
static gboolean close_hud(GtkWindow *window, gpointer data) {
  g_main_loop_quit(loop);
  return TRUE;
}
int main(int argc, char **argv) {
  if (argc != 2 || !g_regex_match_simple("^[0-9]{1,5}$", argv[1], 0, 0))
    return 2;
  g_setenv("GDK_BACKEND", "wayland", TRUE);
  if (!gtk_init_check() || !gtk_layer_is_supported()) {
    g_printerr("Wayland layer shell unavailable\n");
    return 1;
  }
  loop = g_main_loop_new(NULL, FALSE);
  GtkWindow *window = GTK_WINDOW(gtk_window_new());
  gtk_window_set_decorated(window, FALSE);
  gtk_window_set_default_size(window, 340, 38);
  gtk_layer_init_for_window(window);
  gtk_layer_set_namespace(window, "path-of-assistant");
  gtk_layer_set_layer(window, GTK_LAYER_SHELL_LAYER_OVERLAY);
  gtk_layer_set_anchor(window, GTK_LAYER_SHELL_EDGE_TOP, TRUE);
  gtk_layer_set_margin(window, GTK_LAYER_SHELL_EDGE_TOP, 12);
  gtk_layer_set_keyboard_mode(window, GTK_LAYER_SHELL_KEYBOARD_MODE_ON_DEMAND);
  GtkCssProvider *css = gtk_css_provider_new();
  gtk_css_provider_load_from_string(css, "window {background: transparent;}");
  gtk_style_context_add_provider_for_display(
      gdk_display_get_default(), GTK_STYLE_PROVIDER(css),
      GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
  WebKitWebView *view = WEBKIT_WEB_VIEW(webkit_web_view_new());
  GdkRGBA transparent = {0};
  webkit_web_view_set_background_color(view, &transparent);
  gtk_window_set_child(window, GTK_WIDGET(view));
  g_signal_connect(window, "close-request", G_CALLBACK(close_hud), NULL);
  g_signal_connect(view, "notify::title", G_CALLBACK(resize_hud), window);
  g_autofree char *url = g_strdup_printf(
      "http://127.0.0.1:%s/overlay?native=1&wayland=1", argv[1]);
  webkit_web_view_load_uri(view, url);
  gtk_window_present(window);
  g_main_loop_run(loop);
  gtk_window_destroy(window);
  return 0;
}
