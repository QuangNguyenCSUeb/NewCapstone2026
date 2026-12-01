from flask import Blueprint, request, jsonify
import subprocess
from google.cloud import storage
from config import Config
from collector.log_parser import parse_raw_input, extract_summary
from api.ai_integration import analyze_compliance
from database.db import (
    save_scan,
    save_compliance_items,
    get_all_scans,
    get_scan_by_id,
    get_latest_scan,
    get_compliance_items,
    get_compliance_summary
)

api = Blueprint("api", __name__)


def _gcs_bucket():
    return storage.Client().bucket(Config.GCS_BUCKET)


@api.route("/api/pilog/files", methods=["GET"])
def pilog_files():
    """List text files in the bucket's pilog prefix."""
    try:
        prefix = Config.GCS_PILOG_PREFIX
        files = sorted(
            blob.name[len(prefix):]
            for blob in _gcs_bucket().list_blobs(prefix=prefix)
            if not blob.name.endswith("/")
            and blob.name[len(prefix):].lower().endswith((".txt", ".log"))
        )
    except Exception as error:
        return jsonify({"files": [], "error": f"Could not access Cloud Storage: {error}"}), 502

    return jsonify({"files": files, "bucket": Config.GCS_BUCKET, "prefix": prefix}), 200


@api.route("/api/pilog/file", methods=["GET"])
def pilog_file():
    """Read one text file from the bucket's pilog prefix."""
    filename = request.args.get("name", "").strip()
    if not filename:
        return jsonify({"error": "A pilog file name is required."}), 400

    try:
        if filename.startswith("/") or ".." in filename.split("/"):
            return jsonify({"error": "Invalid pilog file name."}), 400
        blob_name = f"{Config.GCS_PILOG_PREFIX}{filename}"
        blob = _gcs_bucket().blob(blob_name)
        if not blob.exists():
            raise FileNotFoundError(filename)
        content = blob.download_as_text(encoding="utf-8")
    except FileNotFoundError:
        return jsonify({"error": "That pilog file was not found."}), 404
    except UnicodeDecodeError:
        return jsonify({"error": "The selected pilog file is not valid UTF-8 text."}), 400
    except Exception as error:
        return jsonify({"error": f"Could not read Cloud Storage file: {error}"}), 502

    return jsonify({"file": filename, "raw_output": content}), 200


@api.route("/api/diagnostic", methods=["GET"])
def diagnostic():
    """Collect a fresh Linux diagnostic snapshot for the scan input form."""
    commands = ["uname -a", "ip addr", "lscpu", "free -h", "df -h", "uptime"]
    output = []

    try:
        for command in commands:
            result = subprocess.run(
                command.split(),
                capture_output=True,
                text=True,
                timeout=10,
                check=False,
            )
            if result.returncode != 0:
                error = result.stderr.strip() or f"Command exited with status {result.returncode}."
                return jsonify({"error": f"Could not collect diagnostic command '{command}': {error}"}), 500
            output.append(result.stdout.strip())
    except FileNotFoundError as error:
        return jsonify({"error": f"Diagnostic command is unavailable: {error.filename}"}), 500
    except subprocess.TimeoutExpired:
        return jsonify({"error": "Diagnostic collection timed out."}), 504

    return jsonify({"raw_output": "\n".join(part for part in output if part)}), 200


@api.route("/api/submit", methods=["POST"])
def submit():
    data = request.get_json()
    if not data or not data.get("raw_output"):
        return jsonify({"error": "No output provided."}), 400
    raw_output = data["raw_output"].strip()
    if len(raw_output) < 20:
        return jsonify({"error": "Output too short."}), 400

    sections  = parse_raw_input(raw_output)
    summary   = extract_summary(sections)
    ai_result = analyze_compliance(sections, summary)

    scan_id = save_scan(
        raw_output = raw_output,
        ai_summary = ai_result["summary"],
        ai_raw     = ai_result["raw"]
    )
    save_compliance_items(scan_id, ai_result["items"])

    return jsonify({
        "scan_id": scan_id,
        "summary": ai_result["summary"],
        "items":   ai_result["items"],
        "specs":   summary
    }), 200


@api.route("/api/latest", methods=["GET"])
def latest():
    scan = get_latest_scan()
    if not scan:
        return jsonify({"message": "No scans yet."}), 204
    items  = get_compliance_items(scan["id"])
    counts = get_compliance_summary(scan["id"])
    return jsonify({"scan": scan, "items": items, "counts": counts}), 200


@api.route("/api/history", methods=["GET"])
def history():
    scans = get_all_scans()
    return jsonify({"scans": scans}), 200


@api.route("/api/scan/<int:scan_id>", methods=["GET"])
def scan_detail(scan_id):
    scan = get_scan_by_id(scan_id)
    if not scan:
        return jsonify({"error": "Scan not found."}), 404
    items  = get_compliance_items(scan_id)
    counts = get_compliance_summary(scan_id)
    return jsonify({"scan": scan, "items": items, "counts": counts}), 200


@api.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "online"}), 200
