import { useState, useEffect, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";
import "./App.css";

export default function App() {
  const [petugas, setPetugas] = useState(() => localStorage.getItem("nama_petugas") || "");
  const [kodeTitik, setKodeTitik] = useState("");
  const [manualKode, setManualKode] = useState("");
  const [status, setStatus] = useState("Aman");
  const [catatan, setCatatan] = useState("");
  const [koordinat, setKoordinat] = useState({ lat: "", lng: "" });
  const [gpsStatus, setGpsStatus] = useState("Menunggu lokasi...");
  
  const [fotoBase64, setFotoBase64] = useState("");
  const [fotoPreview, setFotoPreview] = useState("");
  const [compressInfo, setCompressInfo] = useState("");
  
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const fileInputRef = useRef(null);

  // Simpan nama petugas otomatis
  useEffect(() => {
    localStorage.setItem("nama_petugas", petugas.trim());
  }, [petugas]);

  // Pantau GPS
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsStatus("GPS tidak didukung browser ini.");
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setKoordinat({ lat, lng });
        setGpsStatus(`${lat}, ${lng}`);
      },
      (err) => setGpsStatus(`GPS belum aktif (${err.message})`),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Inisialisasi QR Scanner
  useEffect(() => {
    const html5QrCode = new Html5Qrcode("reader");
    html5QrCode
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          setKodeTitik(decodedText.trim());
          if (navigator.vibrate) navigator.vibrate(150);
        },
        () => {}
      )
      .catch((err) => {
        setFeedback({ type: "error", text: `Gagal membuka kamera: ${err}` });
      });

    return () => {
      if (html5QrCode.isScanning) {
        html5QrCode.stop().catch(() => {});
      }
    };
  }, []);

  const handlePakaiManual = () => {
    if (!manualKode.trim()) return alert("Masukkan kode titik terlebih dahulu.");
    setKodeTitik(manualKode.trim());
  };

  // Fungsi kompresi foto otomatis
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setFotoBase64("");
      setFotoPreview("");
      setCompressInfo("");
      return;
    }

    setCompressInfo("Mengompresi foto...");
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 800;
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.max(1, Math.round((h * maxWidth) / w));
          w = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);

        const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
        const approxKB = Math.max(1, Math.round(((dataUrl.split(",")[1].length * 3) / 4) / 1024));
        const origKB = Math.max(1, Math.round(file.size / 1024));

        setFotoBase64(dataUrl);
        setFotoPreview(dataUrl);
        setCompressInfo(`Terkompresi: ${origKB} KB -> ~${approxKB} KB (${w}x${h}px)`);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!petugas.trim()) return alert("Isi nama petugas terlebih dahulu.");
    if (!kodeTitik) return alert("Scan QR Code atau masukkan kode titik terlebih dahulu.");

    setIsLoading(true);
    setFeedback({ type: "", text: "" });

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petugas: petugas.trim(),
          kode_titik: kodeTitik,
          status,
          catatan: catatan.trim(),
          lat: koordinat.lat,
          lng: koordinat.lng,
          foto_base64: fotoBase64,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Gagal menyimpan data.");

      setFeedback({
        type: data.warning ? "warning" : "success",
        text: data.warning
          ? `Tersimpan di antrean (${kodeTitik}) • ${data.warning}`
          : `Tersimpan di Excel (${kodeTitik}) • ${data.waktu}`,
      });

      // Reset form kecuali nama petugas
      setKodeTitik("");
      setManualKode("");
      setCatatan("");
      setStatus("Aman");
      setFotoBase64("");
      setFotoPreview("");
      setCompressInfo("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setFeedback({ type: "error", text: `Gagal kirim: ${err.message}` });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Patroli Security</h2>
        <p className="sub">Scan QR titik patroli, ambil foto kondisi, lalu kirim ke Excel.</p>

        <label>Nama Petugas</label>
        <input
          type="text"
          value={petugas}
          onChange={(e) => setPetugas(e.target.value)}
          placeholder="Contoh: Faris"
        />

        <label>1. Scan QR Code Titik</label>
        <div id="reader"></div>

        <div className="info-row">
          <span>
            Titik: <span className="badge">{kodeTitik || "Belum di-scan"}</span>
          </span>
        </div>
        <div className="info-row">
          <span className="gps-text">GPS: {gpsStatus}</span>
        </div>

        <label>Input Kode Manual (Cadangan)</label>
        <div className="manual-row">
          <input
            type="text"
            value={manualKode}
            onChange={(e) => setManualKode(e.target.value)}
            placeholder="Contoh: CHK-01-GERBANG-UTAMA"
          />
          <button type="button" className="btn-secondary" onClick={handlePakaiManual}>
            Pakai
          </button>
        </div>
      </div>

      <form className="card" onSubmit={handleSubmit}>
        <label>2. Kondisi Titik</label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="Aman">Aman / Normal</option>
          <option value="Temuan">Ada Temuan / Kendala</option>
        </select>

        <label>3. Foto Lokasi / Temuan (Otomatis Terkompresi)</label>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
        />
        {fotoPreview && (
          <div className="preview-box">
            <img src={fotoPreview} alt="Preview foto patroli" />
            <div className="compress-info">{compressInfo}</div>
          </div>
        )}

        <label>Catatan (Opsional)</label>
        <textarea
          rows="2"
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          placeholder="Isi jika ada pintu terbuka, lampu mati, dll."
        />

        <button type="submit" disabled={!kodeTitik || isLoading}>
          {isLoading ? "Menyimpan ke Excel..." : "Kirim Laporan ke Excel"}
        </button>

        {feedback.text && (
          <div className={`status-msg ${feedback.type}`}>{feedback.text}</div>
        )}
      </form>
    </div>
  );
}