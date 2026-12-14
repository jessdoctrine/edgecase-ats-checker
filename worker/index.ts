/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/ask-edgecase" && request.method === "POST") {
      try {
        const body = await request.json() as { question?: string; resume?: string; job?: string };
        const question = String(body.question || "").trim().slice(0, 500);
        const resume = String(body.resume || "").trim().slice(0, 10000);
        const job = String(body.job || "").trim().slice(0, 10000);
        if (!question) return Response.json({ answer: "Please enter a question first." }, { status: 400 });
        if (!resume || !job) return Response.json({ answer: "Paste both your resume and the target job above first. Then I can give you a grounded answer instead of generic advice." });

        const resumeWords = new Set((resume.toLowerCase().match(/[a-z][a-z0-9+#.]{2,}/g) || []));
        const jobWords = [...new Set(job.toLowerCase().match(/[a-z][a-z0-9+#.]{2,}/g) || [])];
        const ignored = new Set(["the","and","for","with","that","this","from","are","your","you","our","job","work","role","team","required","preferred","experience"]);
        const missing = jobWords.filter((word) => !ignored.has(word) && !resumeWords.has(word)).slice(0, 6);
        const bullets = resume.split("\n").map((line) => line.trim()).filter((line) => /^[-•*]/.test(line));
        const weakBullet = bullets.find((line) => !/\d/.test(line) || !/\b(led|built|improved|reduced|increased|created|analyzed|reviewed|managed|resolved|trained|evaluated|tested)\b/i.test(line));
        const lowerQuestion = question.toLowerCase();
        let answer: string;
        if (/bullet|rewrite|improve one/.test(lowerQuestion)) {
          answer = weakBullet
            ? `Start with this bullet: “${weakBullet.replace(/^[-•*]\s*/, "")}” Make the action clearer, then add truthful scope or impact if you have it. A useful structure is: action + what you handled + why it mattered. I won’t add a number or result that your resume does not support.`
            : "Paste at least one experience bullet beginning with a dash or bullet symbol. I’ll identify the clearest place to strengthen without inventing duties or results.";
        } else if (/missing|term|keyword|skill/.test(lowerQuestion)) {
          answer = missing.length
            ? `Check these job-specific terms first: ${missing.join(", ")}. Add only the ones your actual experience supports, and place them inside evidence—not a keyword list. If a term is unfamiliar or untrue, leave it out.`
            : "Your resume already covers much of the job’s language. Focus next on making the evidence behind those terms easier to see in your experience bullets.";
        } else {
          answer = weakBullet
            ? `Your best first move is strengthening this bullet: “${weakBullet.replace(/^[-•*]\s*/, "")}” Lead with a clear action and add truthful scope, frequency, or impact if your experience supports it. After that, review ${missing.slice(0, 3).join(", ") || "the job’s most repeated skills"}.`
            : `Start by reviewing ${missing.slice(0, 4).join(", ") || "your strongest matching skills"}. Connect each truthful match to a specific example instead of adding standalone keywords.`;
        }
        return Response.json({ answer });
      } catch {
        return Response.json({ answer: "I couldn’t review that request just now. Your text was not saved—please try again." }, { status: 500 });
      }
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },
};

export default worker;
