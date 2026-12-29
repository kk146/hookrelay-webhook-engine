package com.kokilamishra.hookrelay;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

@SpringBootApplication
@RestController
@RequestMapping("/api/hooks")
@CrossOrigin(origins = "*")
public class HookRelayApplication {
    private final List<Map<String, Object>> deliveries = new CopyOnWriteArrayList<>();

    public static void main(String[] args) {
        SpringApplication.run(HookRelayApplication.class, args);
    }

    @PostMapping("/sign")
    public Map<String, Object> signAndQueue(@RequestBody Map<String, String> body) throws Exception {
        String event = body.getOrDefault("event", "payment.succeeded");
        String target = body.getOrDefault("targetUrl", "https://example.com/webhook");
        String secret = body.getOrDefault("secret", "demo-secret-key");
        String payload = body.getOrDefault("payload", "{}");
        String signature = hmacSha256(secret, payload);
        Map<String, Object> rec = Map.of(
            "id", UUID.randomUUID().toString(),
            "event", event,
            "targetUrl", target,
            "signature", signature,
            "attempts", 1,
            "backoffSeconds", List.of(5, 30, 120),
            "status", "queued",
            "queuedAt", Instant.now().toString()
        );
        deliveries.add(rec);
        return rec;
    }

    @GetMapping("/deliveries")
    public List<Map<String, Object>> list() { return deliveries; }

    private static String hmacSha256(String secret, String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }
}
