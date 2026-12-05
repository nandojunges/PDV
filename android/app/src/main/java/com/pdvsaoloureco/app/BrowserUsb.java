package com.pdvsaoloureco.app;

import android.util.Base64;
import com.getcapacitor.JSObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

final class BrowserUsb {
    private BrowserUsb() {}

    private static String encode(byte[] data) {
        return Base64.encodeToString(data, Base64.NO_WRAP);
    }

    static JSObject request(JSObject payload) throws IOException {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress("127.0.0.1", 18743), 500);
            socket.setSoTimeout(9500);
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(
                payload.getString("code").getBytes(StandardCharsets.UTF_8));
            SecretKeySpec key = new SecretKeySpec(digest, "AES");
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            cipher.updateAAD("sunmi-request-v1".getBytes(StandardCharsets.UTF_8));
            String nonce = encode(cipher.getIV());
            JSObject request = new JSObject(payload.toString());
            request.remove("code");
            request.remove("approveUsb");
            request.put("at", System.currentTimeMillis());
            JSObject frame = new JSObject();
            frame.put("iv", nonce);
            if (payload.optBoolean("approveUsb")) frame.put("pairKey",encode(digest));
            frame.put("data", encode(cipher.doFinal(request.toString().getBytes(StandardCharsets.UTF_8))));
            socket.getOutputStream().write((frame.toString()+"\n").getBytes(StandardCharsets.UTF_8));
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            InputStream in = socket.getInputStream();
            int value;
            while ((value = in.read()) != '\n') {
                if (value < 0 || bytes.size() >= 16384) throw new IOException("Resposta USB incompleta");
                bytes.write(value);
            }
            JSObject response = new JSObject(bytes.toString("UTF-8"));
            if (response.has("error")) {
                JSObject error = new JSObject();
                error.put("error", response.optString("error","Confira a conexão USB"));
                error.put("httpStatus", response.optInt("httpStatus",503));
                error.put("usbPair", response.optInt("httpStatus")==428);
                return error;
            }
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, Base64.decode(response.getString("iv"), Base64.DEFAULT)));
            cipher.updateAAD(("sunmi-reply-v1:"+nonce).getBytes(StandardCharsets.UTF_8));
            JSObject reply = new JSObject(new String(cipher.doFinal(Base64.decode(response.getString("data"),Base64.DEFAULT)),StandardCharsets.UTF_8));
            reply.put("httpStatus",200);
            return reply;
        } catch (Exception e) { throw new IOException("Conexão direta pelo cabo indisponível", e); }
    }
}
