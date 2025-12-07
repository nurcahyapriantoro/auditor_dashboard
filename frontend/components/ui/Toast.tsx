"use client";
import { useEffect, useState } from 'react';

export default function Toast({ message, type = 'info' }: { message: string | null; type?: 'success' | 'error' | 'info' }) {
  const [show, setShow] = useState(!!message);
  useEffect(() => {
    setShow(!!message);
    if (message) {
      const t = setTimeout(() => setShow(false), 4000);
      return () => clearTimeout(t);
    }
  }, [message]);
  if (!show || !message) return null;
  const color = type === 'success' ? 'bg-green-600' : type === 'error' ? 'bg-red-600' : 'bg-slate-800';
  return (
    <div className={`fixed bottom-6 right-6 text-white px-4 py-2 rounded ${color} shadow-soft`}>{message}</div>
  );
}