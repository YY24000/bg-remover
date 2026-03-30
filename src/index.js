/**
 * BG Remover - 图片背景移除工具
 * Cloudflare Worker + Remove.bg API
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: corsHeaders(request),
      });
    }

    // 路由
    if (url.pathname === '/' || url.pathname === '') {
      return new Response(HTML_CONTENT, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', ...corsHeaders(request) },
      });
    }

    if (url.pathname === '/api/remove-bg' && request.method === 'POST') {
      return handleRemoveBg(request, env);
    }

    if (url.pathname === '/health') {
      return jsonResponse({ status: 'ok' });
    }

    return new Response('Not Found', { status: 404 });
  },
};

async function handleRemoveBg(request, env) {
  const apiKey = env.REMOVEBG_API_KEY;
  if (!apiKey) {
    return jsonResponse({ detail: '服务未配置 API Key' }, 500);
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return jsonResponse({ detail: '请上传图片文件' }, 400);
    }

    if (file.size > 10 * 1024 * 1024) {
      return jsonResponse({ detail: '文件大小不能超过 10MB' }, 400);
    }

    if (!file.type.startsWith('image/')) {
      return jsonResponse({ detail: '请上传图片文件' }, 400);
    }

    // 调用 Remove.bg API
    const apiFormData = new FormData();
    apiFormData.append('image_file', file);
    apiFormData.append('size', 'auto');

    const resp = await fetch('https://api.remove.bg/v1.0/removebg', {
      method: 'POST',
      headers: {
        'X-Api-Key': apiKey,
      },
      body: apiFormData,
    });

    if (!resp.ok) {
      const errors = await resp.json().catch(() => ({}));
      const msg = errors?.errors?.[0]?.title || `Remove.bg API 错误 (${resp.status})`;
      return jsonResponse({ detail: msg }, resp.status === 402 ? 429 : 502);
    }

    const blob = await resp.blob();
    const filename = file.name.replace(/\.[^.]+$/, '') + '-no-bg.png';

    return new Response(blob, {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="${filename}"`,
        ...corsHeaders(request),
      },
    });
  } catch (e) {
    return jsonResponse({ detail: `处理失败: ${e.message}` }, 500);
  }
}

function corsHeaders(request) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

// ===== 前端 HTML（内联） =====
const HTML_CONTENT = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>背景移除工具 - BG Remover</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: #0f0f0f;
            color: #e0e0e0;
            min-height: 100vh;
        }
        .header { text-align: center; padding: 3rem 1rem 1rem; }
        .header h1 {
            font-size: 2.5rem;
            background: linear-gradient(135deg, #6366f1, #8b5cf6, #a855f7);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            margin-bottom: 0.5rem;
        }
        .header p { color: #888; font-size: 1.1rem; }
        .container { max-width: 1100px; margin: 2rem auto; padding: 0 1rem; }

        .upload-zone {
            border: 2px dashed #333; border-radius: 16px;
            padding: 4rem 2rem; text-align: center; cursor: pointer;
            transition: all 0.3s; background: #1a1a1a;
        }
        .upload-zone:hover, .upload-zone.drag-over {
            border-color: #6366f1; background: #1e1b2e;
        }
        .upload-zone .icon { font-size: 3rem; margin-bottom: 1rem; }
        .upload-zone .text { color: #888; }
        .upload-zone .text strong { color: #6366f1; }
        .upload-zone input { display: none; }

        .processing { display: none; text-align: center; padding: 3rem; }
        .processing.active { display: block; }
        .spinner {
            width: 48px; height: 48px; border: 4px solid #333;
            border-top-color: #6366f1; border-radius: 50%;
            animation: spin 0.8s linear infinite; margin: 0 auto 1rem;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        .result { display: none; margin-top: 2rem; }
        .result.active { display: block; }
        .compare { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
        .compare-panel { background: #1a1a1a; border-radius: 16px; overflow: hidden; }
        .compare-panel .label {
            padding: 0.75rem 1rem; font-weight: 600; font-size: 0.9rem;
            color: #888; background: #111;
        }
        .compare-panel .preview {
            padding: 1rem; min-height: 300px; display: flex;
            align-items: center; justify-content: center;
            background-image:
                linear-gradient(45deg, #222 25%, transparent 25%),
                linear-gradient(-45deg, #222 25%, transparent 25%),
                linear-gradient(45deg, transparent 75%, #222 75%),
                linear-gradient(-45deg, transparent 75%, #222 75%);
            background-size: 20px 20px;
            background-position: 0 0, 0 10px, 10px -10px, -10px 0px;
        }
        .compare-panel:first-child .preview { background: #1a1a1a; }
        .compare-panel img { max-width: 100%; max-height: 400px; object-fit: contain; }

        .actions { display: flex; justify-content: center; gap: 1rem; margin-top: 2rem; }
        .btn {
            padding: 0.8rem 2rem; border: none; border-radius: 12px;
            font-size: 1rem; font-weight: 600; cursor: pointer; transition: all 0.2s;
        }
        .btn-primary {
            background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white;
        }
        .btn-primary:hover { opacity: 0.9; transform: translateY(-1px); }
        .btn-secondary { background: #2a2a2a; color: #e0e0e0; }
        .btn-secondary:hover { background: #333; }

        .error {
            display: none; background: #3b1111; border: 1px solid #7f1d1d;
            color: #fca5a5; padding: 1rem 1.5rem; border-radius: 12px;
            margin-top: 1rem; text-align: center;
        }
        .error.active { display: block; }

        .footer { text-align: center; padding: 2rem; color: #555; font-size: 0.85rem; }
        @media (max-width: 700px) {
            .compare { grid-template-columns: 1fr; }
            .header h1 { font-size: 1.8rem; }
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>✂️ 背景移除工具</h1>
        <p>上传图片，一键移除背景</p>
    </div>
    <div class="container">
        <div class="upload-zone" id="uploadZone">
            <div class="icon">📷</div>
            <div class="text">
                拖拽图片到这里，或 <strong>点击选择文件</strong><br>
                <small>支持 JPG / PNG / WebP，最大 10MB</small>
            </div>
            <input type="file" id="fileInput" accept="image/jpeg,image/png,image/webp">
        </div>
        <div class="processing" id="processing">
            <div class="spinner"></div>
            <p>正在处理中，请稍候...</p>
        </div>
        <div class="error" id="error"></div>
        <div class="result" id="result">
            <div class="compare">
                <div class="compare-panel">
                    <div class="label">📄 原图</div>
                    <div class="preview"><img id="originalImg"></div>
                </div>
                <div class="compare-panel">
                    <div class="label">✨ 移除背景后</div>
                    <div class="preview"><img id="resultImg"></div>
                </div>
            </div>
            <div class="actions">
                <button class="btn btn-primary" id="downloadBtn">⬇️ 下载 PNG</button>
                <button class="btn btn-secondary" id="resetBtn">🔄 重新上传</button>
            </div>
        </div>
    </div>
    <div class="footer">Powered by Remove.bg API · Cloudflare Workers</div>

    <script>
        const uploadZone = document.getElementById('uploadZone');
        const fileInput = document.getElementById('fileInput');
        const processing = document.getElementById('processing');
        const result = document.getElementById('result');
        const error = document.getElementById('error');
        const originalImg = document.getElementById('originalImg');
        const resultImg = document.getElementById('resultImg');
        const downloadBtn = document.getElementById('downloadBtn');
        const resetBtn = document.getElementById('resetBtn');
        let resultBlobUrl = null;

        uploadZone.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => {
            if (e.target.files[0]) processFile(e.target.files[0]);
        });
        uploadZone.addEventListener('dragover', (e) => {
            e.preventDefault(); uploadZone.classList.add('drag-over');
        });
        uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
        uploadZone.addEventListener('drop', (e) => {
            e.preventDefault(); uploadZone.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (file && file.type.startsWith('image/')) processFile(file);
        });

        async function processFile(file) {
            error.classList.remove('active');
            result.classList.remove('active');
            processing.classList.add('active');
            uploadZone.style.display = 'none';
            originalImg.src = URL.createObjectURL(file);

            const formData = new FormData();
            formData.append('file', file);

            try {
                const resp = await fetch('/api/remove-bg', { method: 'POST', body: formData });
                if (!resp.ok) {
                    const data = await resp.json().catch(() => ({}));
                    throw new Error(data.detail || '请求失败');
                }
                const blob = await resp.blob();
                if (resultBlobUrl) URL.revokeObjectURL(resultBlobUrl);
                resultBlobUrl = URL.createObjectURL(blob);
                resultImg.src = resultBlobUrl;
                processing.classList.remove('active');
                result.classList.add('active');
                downloadBtn.onclick = () => {
                    const a = document.createElement('a');
                    a.href = resultBlobUrl;
                    a.download = file.name.replace(/\\.[^.]+$/, '') + '-no-bg.png';
                    a.click();
                };
            } catch (err) {
                processing.classList.remove('active');
                uploadZone.style.display = '';
                error.textContent = err.message;
                error.classList.add('active');
            }
        }

        resetBtn.addEventListener('click', () => {
            result.classList.remove('active');
            uploadZone.style.display = '';
            fileInput.value = '';
            if (resultBlobUrl) { URL.revokeObjectURL(resultBlobUrl); resultBlobUrl = null; }
        });
    </script>
</body>
</html>`;
`;
