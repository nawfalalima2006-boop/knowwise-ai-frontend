import os, re, uuid
from flask import Flask, request, jsonify
from flask_cors import CORS
from pypdf import PdfReader

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 15 * 1024 * 1024
CORS(app)  # after deployment, limit this to your Vercel address
os.makedirs("uploads", exist_ok=True)
STOP = set("a an the is are was of in on to and or what which how why does do this that paper for with".split())

def words(text):
    return set(re.findall(r"[a-z0-9]+", text.lower())) - STOP

@app.post("/upload")
def upload():
    f = request.files.get("file")
    if not f or not f.filename.lower().endswith(".pdf"):
        return jsonify(error="Please choose a PDF."), 400
    name = uuid.uuid4().hex + ".pdf"
    path = os.path.join("uploads", name)
    f.save(path)
    try:
        reader = PdfReader(path)
        pages = len(reader.pages)
        if not any((p.extract_text() or "").strip() for p in reader.pages):
            raise ValueError
    except Exception:
        os.remove(path)
        return jsonify(error="No readable text in this PDF."), 400
    return jsonify(filename=name, pages=pages)

@app.post("/ask-uploaded")
def ask():
    data = request.get_json(silent=True) or {}
    name, question = str(data.get("filename", "")), str(data.get("question", ""))
    path = os.path.join("uploads", name)
    if not re.fullmatch(r"[0-9a-f]{32}\.pdf", name) or not os.path.exists(path):
        return jsonify(error="Paper not found on the server. Upload it again."), 404
    q, hits = words(question), []
    for number, page in enumerate(PdfReader(path).pages, 1):
        text = " ".join((page.extract_text() or "").split())
        for i in range(0, len(text), 500):
            chunk = text[i:i + 600]
            score = len(q & words(chunk))
            if score:
                hits.append((score, number, chunk))
    if not hits:
        return jsonify(answer="I found no matching passage in this paper.", sources=[])
    top = sorted(hits, key=lambda h: -h[0])[:3]
    return jsonify(answer="These passages match your question most closely.",
                   sources=[{"page": n, "text": t} for _, n, t in top])

if __name__ == "__main__":
    app.run()
