import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { createWorker } from 'tesseract.js';
import { Camera, Loader2, ScanLine, Search, Upload, AlertTriangle } from './meditrace-icons';
import { Modal } from './ui';
import { extractFieldsFromOcrText } from '../lib/offlineDb';

/**
 * Unified medicine scanner modal:
 *   1. Live camera QR/barcode scanning using ZXing
 *   2. Image upload for QR decode OR offline Tesseract.js OCR
 *   3. Manual batch entry fallback
 *
 * Uses locally bundled `/tesseract/` worker + WASM + `eng.traineddata.gz`
 * so OCR operates completely offline after initial installation.
 */
export function ScannerModal({ onClose, onVerify }) {
  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [manualBatch, setManualBatch] = useState('');
  const [ocrPreview, setOcrPreview] = useState('');

  const stopCamera = () => {
    try {
      controlsRef.current?.stop();
      controlsRef.current = null;
    } catch {
      // ignore
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setErrorMsg('');
    setStatusMsg('Starting camera scanner…');
    try {
      const reader = new BrowserMultiFormatReader();
      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      if (!devices.length) throw new Error('No camera detected on this device. Upload an image or enter a batch number below.');
      const rear = devices.find((d) => /back|rear|environment/i.test(d.label)) || devices[0];
      setCameraActive(true);
      setStatusMsg('Point camera at QR code or barcode…');
      controlsRef.current = await reader.decodeFromVideoDevice(rear.deviceId, videoRef.current, (result) => {
        if (result) {
          const text = result.getText();
          stopCamera();
          onVerify({ qr_payload: text, input_method: 'qr' });
        }
      });
    } catch (err) {
      setCameraActive(false);
      setStatusMsg('');
      setErrorMsg(err?.message || 'Camera permission denied or unavailable.');
    }
  };

  const handleImageFile = async (file) => {
    if (!file) return;
    stopCamera();
    setErrorMsg('');
    setOcrPreview('');
    setBusy(true);
    setStatusMsg('Checking image for QR code first…');
    const url = URL.createObjectURL(file);
    try {
      // 1. Try ZXing QR decode from uploaded image first
      try {
        const reader = new BrowserMultiFormatReader();
        const img = new Image();
        img.src = url;
        await img.decode();
        const qrRes = await reader.decodeFromImageElement(img);
        if (qrRes?.getText()) {
          onVerify({ qr_payload: qrRes.getText(), input_method: 'qr' });
          return;
        }
      } catch {
        // No QR found in image — fall back to offline OCR
      }

      // 2. Run local offline Tesseract.js OCR
      setStatusMsg('Running offline OCR on medicine label…');
      const worker = await createWorker('eng', 1, {
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract',
        langPath: '/tesseract',
        gzip: true,
        workerBlobURL: false,
      });
      const { data } = await worker.recognize(file);
      await worker.terminate();

      const rawText = data?.text || '';
      setOcrPreview(rawText.trim().slice(0, 260));
      const fields = extractFieldsFromOcrText(rawText);
      if (fields.batch_number) {
        onVerify({
          batch_number: fields.batch_number,
          expiry_date: fields.expiry_date || undefined,
          ocr_text: rawText,
          input_method: 'ocr',
        });
      } else {
        onVerify({ ocr_text: '', input_method: 'ocr' });
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not scan image. Try clearer lighting or enter batch manually.');
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
      setStatusMsg('');
    }
  };

  return (
    <Modal
      title="Scan Medicine Strip or QR"
      subtitle="Camera QR scanning & local offline Tesseract OCR run directly on your device."
      onClose={() => {
        stopCamera();
        onClose();
      }}
      maxWidth="max-w-lg"
    >
      {/* Camera Viewport */}
      <div className="relative flex h-56 items-center justify-center overflow-hidden rounded-xl bg-[#102D32] text-slate-200">
        <video ref={videoRef} className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`} playsInline muted />
        {!cameraActive && (
          <div className="z-10 flex flex-col items-center gap-3 px-6 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-emerald-300">
              <ScanLine className="h-6 w-6" />
            </div>
            <p className="text-xs text-slate-300">Align the medicine QR code or blister strip inside the frame</p>
            <button
              type="button"
              onClick={startCamera}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#066660] disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              Start Camera
            </button>
          </div>
        )}
        {/* Corner brackets */}
        <span className="pointer-events-none absolute left-10 top-6 h-6 w-6 border-l-2 border-t-2 border-emerald-300/80" />
        <span className="pointer-events-none absolute right-10 top-6 h-6 w-6 border-r-2 border-t-2 border-emerald-300/80" />
        <span className="pointer-events-none absolute bottom-6 left-10 h-6 w-6 border-b-2 border-l-2 border-emerald-300/80" />
        <span className="pointer-events-none absolute bottom-6 right-10 h-6 w-6 border-b-2 border-r-2 border-emerald-300/80" />
      </div>

      {cameraActive && (
        <button
          type="button"
          onClick={stopCamera}
          className="mt-2 w-full rounded-lg border border-slate-200 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Stop Camera
        </button>
      )}

      {statusMsg && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#EEF9F8] px-3 py-2 text-xs font-medium text-[#087F78]">
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {ocrPreview && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
          <b className="text-slate-800">OCR extracted text:</b> {ocrPreview}
        </div>
      )}

      {/* Upload photo for QR or offline OCR */}
      <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-[#087F78] transition hover:border-[#087F78] hover:bg-[#EEF9F8]">
        <Upload className="h-4 w-4" />
        Upload Medicine Photo (QR Decode or Offline OCR)
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          disabled={busy}
          onChange={(e) => handleImageFile(e.target.files?.[0])}
        />
      </label>

      {/* Manual batch input */}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!manualBatch.trim()) return;
          stopCamera();
          onVerify({ batch_number: manualBatch.trim(), input_method: 'manual' });
        }}
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={manualBatch}
            onChange={(e) => setManualBatch(e.target.value)}
            placeholder="Or enter batch number manually…"
            className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs outline-none focus:border-[#087F78] focus:ring-2 focus:ring-[#087F78]/15"
          />
        </div>
        <button
          type="submit"
          disabled={!manualBatch.trim() || busy}
          className="rounded-lg bg-[#087F78] px-4 text-xs font-semibold text-white hover:bg-[#066660] disabled:opacity-50"
        >
          Check
        </button>
      </form>
      <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
        Images stay on your device for scanning and OCR. Avoid capturing personal medical records.
      </p>
    </Modal>
  );
}
