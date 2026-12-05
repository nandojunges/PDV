package com.pdvsaoloureco.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name="MealTransport")
public class MealTransportPlugin extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final String API = "https://tesouraria-diretoria.vercel.app/api/caixa?meal=printer";

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled"));
        getActivity().runOnUiThread(() -> {
            int flag = android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
            if (enabled) getActivity().getWindow().addFlags(flag);
            else getActivity().getWindow().clearFlags(flag);
            call.resolve();
        });
    }

    @PluginMethod
    public void request(PluginCall call) {
        JSObject payload = call.getObject("payload");
        if (payload == null) { call.reject("Pedido vazio"); return; }
        worker.execute(() -> {
            try {
                Proxy usb = new Proxy(Proxy.Type.HTTP, new InetSocketAddress("127.0.0.1", 18742));
                JSObject reply;
                try {
                    try {
                        reply = BrowserUsb.request(payload);
                        int status = reply.optInt("httpStatus");
                        if (status == 401 || status == 403 || status >= 500) throw new IOException("USB indisponível");
                    } catch (IOException noBrowser) {
                        reply = post(payload, usb);
                    }
                    reply.put("transport", "USB");
                } catch (IOException noUsb) {
                    // A fila reaproveita o mesmo request na troca de conexão.
                    reply = post(payload, Proxy.NO_PROXY);
                    reply.put("transport", "Rede");
                }
                call.resolve(reply);
            } catch (Exception error) { call.reject("Confira a internet da Sunmi ou a conexão USB com o computador. " + error.getMessage()); }
        });
    }

    private JSObject post(JSObject payload, Proxy route) throws Exception {
        HttpsURLConnection conn = (HttpsURLConnection)new URL(API).openConnection(route);
        try {
            conn.setConnectTimeout(route == Proxy.NO_PROXY ? 6000 : 1200);
            conn.setReadTimeout(9000);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type","application/json");
            try (OutputStream out = conn.getOutputStream()) {
                out.write(payload.toString().getBytes(StandardCharsets.UTF_8));
            }
            int status = conn.getResponseCode();
            try (InputStream input = status < 400 ? conn.getInputStream() : conn.getErrorStream()) {
                if (input == null) throw new IOException("HTTP " + status);
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] chunk = new byte[2048];
                int count;
                while ((count=input.read(chunk)) != -1) {
                    bytes.write(chunk,0,count);
                    if (bytes.size()>32768) throw new IOException("Resposta inválida");
                }
                JSObject reply = new JSObject(bytes.toString("UTF-8"));
                reply.put("httpStatus", status);
                return reply;
            }
        } finally { conn.disconnect(); }
    }

    @Override protected void handleOnDestroy() { worker.shutdownNow(); }
}
