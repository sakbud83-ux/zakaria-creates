import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set(["https://sakbud83-ux.github.io", "https://zakariacreates.com", "https://www.zakariacreates.com"]);
const jsonHeaders = { "Content-Type": "application/json" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (ch) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[ch] ?? ch));

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const originAllowed = allowedOrigins.has(origin);
  const corsHeaders = {
    "Access-Control-Allow-Origin": originAllowed ? origin : "null",
    "Access-Control-Allow-Headers": "content-type, apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };

  if (origin && !originAllowed) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403, headers: { ...jsonHeaders, "Vary": "Origin" },
    });
  }
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, ...jsonHeaders },
    });
  }

  try {
    const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    const expectedPublishableKey = publishableKeys["default"];
    if (!expectedPublishableKey || req.headers.get("apikey") !== expectedPublishableKey) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, ...jsonHeaders },
      });
    }

    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (contentLength > 12000) {
      return new Response(JSON.stringify({ error: "Request too large" }), {
        status: 413, headers: { ...corsHeaders, ...jsonHeaders },
      });
    }

    const body = await req.json();
    if (typeof body.website === "string" && body.website.trim() !== "") {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200, headers: { ...corsHeaders, ...jsonHeaders },
      });
    }

    // Verify Cloudflare Turnstile before processing any genuine enquiry.
    const turnstileSecret = Deno.env.get("TURNSTILE_SECRET");
    const turnstileToken = typeof body.turnstileToken === "string" ? body.turnstileToken : "";
    if (!turnstileSecret || !turnstileToken || turnstileToken.length > 2048) {
      return new Response(JSON.stringify({ error: "Please complete the security check and try again." }), {
        status: 400, headers: { ...corsHeaders, ...jsonHeaders },
      });
    }

    const verifyBody = new URLSearchParams({
      secret: turnstileSecret,
      response: turnstileToken,
    });
    const remoteIp = req.headers.get("cf-connecting-ip");
    if (remoteIp) verifyBody.set("remoteip", remoteIp);

    let turnstileResult: { success?: boolean; action?: string; hostname?: string };
    try {
      const verifyResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: verifyBody,
      });
      if (!verifyResponse.ok) throw new Error("Turnstile verification service unavailable");
      turnstileResult = await verifyResponse.json();
    } catch {
      return new Response(JSON.stringify({ error: "Security verification is temporarily unavailable. Please try again." }), {
        status: 503, headers: { ...corsHeaders, ...jsonHeaders },
      });
    }

    const expectedHostnames = new Set(["www.zakariacreates.com", "localhost", "127.0.0.1"]);
    if (turnstileResult.success !== true ||
        turnstileResult.action !== "contact" ||
        !expectedHostnames.has(turnstileResult.hostname ?? "")) {
      return new Response(JSON.stringify({ error: "Security verification failed. Please try again." }), {
        status: 403, headers: { ...corsHeaders, ...jsonHeaders },
      });
    }

    const fields = ["name", "email", "brand", "project_type", "deliverables", "timeline", "budget", "usage", "details"];
    const values: Record<string, string> = {};
    for (const field of fields) {
      const value = body[field] == null ? "" : String(body[field]).trim();
      if (value.length > (field === "details" ? 3000 : 500)) {
        return new Response(JSON.stringify({ error: "One or more fields are too long." }), {
          status: 400, headers: { ...corsHeaders, ...jsonHeaders },
        });
      }
      values[field] = value;
    }

    if (values.name.length < 2 || values.brand.length < 2 || values.project_type.length < 2 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) || values.email.length > 254) {
      return new Response(JSON.stringify({ error: "Please check the required fields and email address." }), {
        status: 400, headers: { ...corsHeaders, ...jsonHeaders },
      });
    }

    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const secretKey = secretKeys["default"];
    if (!secretKey) throw new Error("Server configuration unavailable");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { error } = await supabase.from("project_inquiries").insert({
      name: values.name,
      email: values.email,
      brand: values.brand,
      project_type: values.project_type,
      deliverables: values.deliverables || null,
      timeline: values.timeline || null,
      budget: values.budget || null,
      usage: values.usage || null,
      details: values.details || null,
    });

    if (error) {
      console.error("Inquiry insert failed:", error.message);
      throw new Error("Could not save enquiry");
    }

    let notificationSent = false;
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      const from = Deno.env.get("NOTIFICATION_FROM") ?? "ZAKARIA CREATES <hello@zakariacreates.com>";
      const rows = [
        ["Contact name", values.name],
        ["Contact email", values.email],
        ["Brand", values.brand],
        ["Project", values.project_type],
        ["Deliverables", values.deliverables || "Not specified"],
        ["Timeline", values.timeline || "Not specified"],
        ["Budget", values.budget || "Not specified"],
        ["Usage rights", values.usage || "To be discussed"],
      ];
      const htmlRows = rows.map(([label, value]) =>
        `<tr><td style="padding:9px 12px;color:#a89b80;border-bottom:1px solid #393126">${escapeHtml(label)}</td><td style="padding:9px 12px;color:#f5f0e7;border-bottom:1px solid #393126">${escapeHtml(value)}</td></tr>`
      ).join("");
      const html = `<div style="background:#0b0b0b;padding:28px;font-family:Arial,sans-serif;color:#f5f0e7"><div style="max-width:640px;margin:auto;border:1px solid #493c27;padding:26px"><p style="color:#d8b978;letter-spacing:3px;font-size:12px">ZAKARIA CREATES</p><h1 style="font-weight:400">New brand enquiry</h1><p style="color:#c8c0b3">A new project request has arrived on your website.</p><table style="width:100%;border-collapse:collapse">${htmlRows}</table><h2 style="font-weight:400;color:#d8b978;margin-top:24px">Campaign brief</h2><p style="white-space:pre-wrap;line-height:1.6">${escapeHtml(values.details || "No additional details supplied")}</p><p style="margin-top:28px"><a style="color:#d8b978" href="https://sakbud83-ux.github.io/zakaria-creates/admin.html">Open private admin dashboard</a></p></div></div>`;
      try {
        const mailResponse = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from,
            to: ["Sakariya@live.com"],
            subject: `New UGC enquiry: ${values.brand} — ${values.project_type}`,
            html,
            reply_to: values.email,
          }),
        });
        if (!mailResponse.ok) {
          console.error("Notification email failed:", mailResponse.status, await mailResponse.text());
        } else {
          notificationSent = true;
        }
      } catch (mailError) {
        console.error("Notification email error:", mailError instanceof Error ? mailError.message : "Unknown");
      }
    } else {
      console.warn("RESEND_API_KEY is not configured; enquiry saved without email notification.");
    }

    return new Response(JSON.stringify({ ok: true, notificationSent }), {
      status: 201, headers: { ...corsHeaders, ...jsonHeaders },
    });
  } catch (error) {
    console.error("Project enquiry error:", error instanceof Error ? error.message : "Unknown error");
    return new Response(JSON.stringify({ error: "We couldn't send your enquiry right now. Please try again or email Sakariya@live.com." }), {
      status: 500, headers: { ...corsHeaders, ...jsonHeaders },
    });
  }
});