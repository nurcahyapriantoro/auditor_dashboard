"use client";
import { useRef, useState } from 'react';
import Toast from './ui/Toast';
import Skeleton from './ui/Skeleton';
import Button from './ui/Button';
import { UploadCloud, CheckCircle, AlertCircle } from 'lucide-react';
import * as XLSX from 'xlsx-js-style';

export default function UploadCard({ apiBase }: { apiBase: string }) {
  const [progress, setProgress] = useState<number>(0);
  const [message, setMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('info');
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const MAX_SIZE = 5 * 1024 * 1024; // 5 MB
  const EXPECTED_SHEET_NAME = 'Ideagen Internal Audit export d';

  const resetState = () => {
    setProgress(0);
    setLoading(false);
    setFileName("");
    setSelectedFile(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const validateFile = (file: File) => {
    const name = (file.name || '').toLowerCase();
    if (!name.endsWith('.xlsx')) {
      setToastType('error');
      setMessage('Unsupported file format. Please use .xlsx.');
      return false;
    }
    if (file.size > MAX_SIZE) {
      setToastType('error');
      setMessage('File size exceeds 5 MB. Reduce rows or compress before uploading.');
      return false;
    }
    return true;
  };

  const validateSheetName = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetNames: string[] = Array.isArray((wb as any).SheetNames) ? (wb as any).SheetNames : [];
      if (!sheetNames.includes(EXPECTED_SHEET_NAME)) {
        const list = sheetNames.length ? `Found: ${sheetNames.join(', ')}` : 'No sheets detected.';
        setToastType('error');
        setMessage(`Invalid sheet name. Expected '${EXPECTED_SHEET_NAME}'. ${list}`);
        return false;
      }
      return true;
    } catch {
      setToastType('error');
      setMessage('Could not read the Excel file. Please re-export from the ACC template and try again.');
      return false;
    }
  };

  const uploadSelectedFile = async () => {
    if (!selectedFile || loading) return;
    const form = new FormData();
    form.append('file', selectedFile);

    setToastType('info');
    setMessage(null);
    setProgress(15);
    try {
      setLoading(true);
      const res = await fetch(`${apiBase}/api/v1/upload`, {
        method: 'POST',
        body: form,
         credentials: 'include',
      });
      setProgress(80);
      const json = await res.json();
      setProgress(100);
      if (!res.ok) {
        setToastType('error');
        throw new Error(json.detail || 'Upload failed');
      }
      setToastType('success');
      setMessage(`Successfully processed ${json.rows_processed} rows.`);
      setSelectedFile(null);
      setFileName('');
      if (inputRef.current) inputRef.current.value = "";
      setTimeout(() => {
        setProgress(0);
      }, 1000);
    } catch (err: any) {
      setMessage(`Error: ${err.message}`);
      setToastType('error');
    } finally {
      setLoading(false);
    }
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!validateFile(file)) {
      resetState();
      return;
    }

    if (!(await validateSheetName(file))) {
      resetState();
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    setToastType('info');
    setMessage('File ready to upload. Click Upload to submit.');
    setProgress(0);
  };

  const onDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!validateFile(file)) {
      resetState();
      return;
    }

    if (!(await validateSheetName(file))) {
      resetState();
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    setToastType('info');
    setMessage('File ready to upload. Click Upload to submit.');
    setProgress(0);
  };

  const onDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => setIsDragging(false);

  return (
    <div className="card p-10 text-center animate-slide-in">
      <h3 className="text-slate-700 font-semibold mb-4">Upload Audit Findings</h3>
      <label
        className={`relative inline-flex flex-col items-center justify-center w-full max-w-md mx-auto h-48 border-2 border-dashed rounded-3xl bg-white cursor-pointer transition-all duration-300 ${
          isDragging ? 'border-brand-navy bg-brand-navy/5 shadow-xl scale-[1.01]' : 'border-slate-300 hover:border-brand-navy hover:shadow-lg'
        }`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <input ref={inputRef} type="file" accept=".xlsx" className="hidden" onChange={onFileChange} />
        <UploadCloud size={40} className="text-brand-navy mb-3" />
        <span className="text-slate-600 font-medium">Drag & drop or click to select a file</span>
        <span className="text-slate-400 text-xs mt-1">Format: .XLSX • Sheet: {EXPECTED_SHEET_NAME} • Max 5 MB</span>
      </label>
      <div className="mt-4 flex flex-col items-center gap-2">
        <Button variant="secondary" onClick={() => inputRef.current?.click()} className="animate-slide-in">
          Choose File Manually
        </Button>
        <Button onClick={uploadSelectedFile} disabled={!selectedFile || loading} className="animate-slide-in">
          Upload
        </Button>
        {fileName && !loading && (
          <div className="flex items-center gap-2 text-sm text-emerald-600 animate-slide-in">
            <CheckCircle size={16} />
            <span>{fileName}</span>
          </div>
        )}
      </div>
      {message && toastType === 'error' && (
        <div className="mt-3 text-sm font-medium text-red-600 animate-slide-in">{message}</div>
      )}
      {progress > 0 && (
        <div className="mt-4 w-full max-w-md mx-auto">
          <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
            <div className="h-full bg-brand-navy transition-all duration-300" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}
      {loading && (
        <div className="mt-4 grid grid-cols-1 gap-2 place-items-center">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-6 w-64" />
        </div>
      )}
      <p className="mt-4 text-xs text-slate-500 max-w-md mx-auto">
        Only .xlsx is accepted. The worksheet name must be exactly <span className="font-semibold">{EXPECTED_SHEET_NAME}</span>.
      </p>
      {!loading && !fileName && (
        <div className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-500 animate-slide-in">
          <AlertCircle size={16} className="text-amber-500" />
          <span>No file selected yet.</span>
        </div>
      )}
      <Toast message={message} type={toastType} />
    </div>
  );
}
