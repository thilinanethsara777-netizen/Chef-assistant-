/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, Square, Save, Loader2, Trash2, Globe, ChefHat, Wand2, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { extractInventory, InventoryItem } from './lib/gemini';

// Web Speech API Types
declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
    chrome: any;
  }
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const playBeep = () => {
    try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        oscillator.type = 'sine';
        oscillator.frequency.value = 880; // A5
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        oscillator.start();
        gainNode.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + 0.1);
        oscillator.stop(audioCtx.currentTime + 0.1);
    } catch (e) {
        console.error('AudioContext not supported');
    }
};

export default function App() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [language, setLanguage] = useState<'si-LK' | 'en-US'>('si-LK');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);

  // Initialize LocalStorage/Chrome Storage
  useEffect(() => {
    if (window.chrome?.storage?.local) {
      window.chrome.storage.local.get(['inventorySync']).then((result: any) => {
        if (result.inventorySync) {
          setItems(result.inventorySync);
        }
      });
    } else {
      const saved = localStorage.getItem('inventorySync');
      if (saved) {
        try {
          setItems(JSON.parse(saved));
        } catch (e) {
          console.error("Failed to parse saved inventory", e);
        }
      }
    }
  }, []);

  const handleProcessTranscript = useCallback(async (textToProcess: string) => {
    if (!textToProcess.trim()) return;
    
    setIsProcessing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const extracted = await extractInventory(textToProcess);
      if (extracted && extracted.length > 0) {
        setItems(prev => {
          const newItems = extracted.map(e => ({ ...e, id: crypto.randomUUID() }));
          return [...prev, ...newItems];
        });
        playBeep();
        setSuccessMsg("අයිතම සාර්ථකව එක් කරන ලදි (Items added)");
        setTimeout(() => setSuccessMsg(null), 3000);
      } else {
        setError("නැවත උත්සාහ කරන්න (Retry - Could not understand)");
      }
    } catch (err) {
      setError("නැවත උත්සාහ කරන්න (Retry - Error processing)");
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const startRecording = () => {
    setError(null);
    setSuccessMsg(null);
    if (!SpeechRecognition) {
      setError("Speech Recognition is not supported in this browser. Please use Chrome.");
      return;
    }

    setTranscript('');
    
    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.continuous = false; // Stop when the user stops talking
    recognition.interimResults = true;

    let finalTranscript = '';

    recognition.onresult = (event: any) => {
      let interim = '';
      let final = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }
      
      finalTranscript += final;
      setTranscript(finalTranscript + interim);
    };

    recognition.onend = () => {
      setIsRecording(false);
      // Wait a tiny bit to make sure final transcript is captured
      setTimeout(() => {
        if (finalTranscript || transcript) {
           handleProcessTranscript(finalTranscript || transcript);
        }
      }, 100);
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      setIsRecording(false);
      if (event.error !== 'no-speech') {
        setError(`Speech recognition error: ${event.error}`);
      }
    };

    recognitionRef.current = recognition;
    setIsRecording(true);
    recognition.start();
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  const handleSync = () => {
    if (window.chrome?.storage?.local) {
      window.chrome.storage.local.set({ inventorySync: items }).then(() => {
        setSuccessMsg("තොග යාවත්කාලීන කර ඇත (Data saved to Chrome Storage)");
        setTimeout(() => setSuccessMsg(null), 3000);
      });
    } else {
      localStorage.setItem('inventorySync', JSON.stringify(items));
      setSuccessMsg("තොග යාවත්කාලීන කර ඇත (Data saved to LocalStorage)");
      setTimeout(() => setSuccessMsg(null), 3000);
    }
  };

  const removeItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  const handleMagicFill = async () => {
    if (window.chrome && window.chrome.tabs) {
       console.log("Sending data to content script...");
       try {
         const [tab] = await window.chrome.tabs.query({ active: true, currentWindow: true });
         if (tab.id) {
           window.chrome.tabs.sendMessage(tab.id, { action: 'magicFill', data: items }, (response: any) => {
             if (response && response.success) {
               setSuccessMsg(`Magic Fill complete! Filled ${response.count} fields.`);
               setTimeout(() => setSuccessMsg(null), 4000);
             }
           });
         }
       } catch (e) {
         setError("Could not communicate with active tab. Ensure you are on stocktake-online.com");
       }
    } else {
       alert("Magic Fill activated!\n\n(In a real Chrome Extension, this would inject data into the active tab via content script.)\n\nData to inject:\n" + JSON.stringify(items, null, 2));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <div className="flex flex-col h-full w-full max-w-5xl mx-auto p-4 md:p-8 space-y-6">
        
        {/* Header */}
        <header className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-2">
          <div className="flex items-center gap-4">
            <div className="bg-[#007bff] text-white p-3 rounded-2xl shadow-lg shadow-blue-500/30">
              <ChefHat className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                Chef's Assistant
              </h1>
              <p className="text-sm font-medium text-slate-500 uppercase tracking-widest mt-1">Smart Inventory Manager</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setLanguage(l => l === 'si-LK' ? 'en-US' : 'si-LK')}
              className="px-4 py-2 bg-white rounded-full text-sm font-bold shadow-sm border border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Globe className="w-4 h-4 text-slate-400" /> 
              {language === 'si-LK' ? 'සිංහල (SI)' : 'English (EN)'}
            </button>
            <div className="hidden md:flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-sm border border-slate-200">
              <div className={`w-2.5 h-2.5 rounded-full ${isProcessing || isRecording ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`}></div>
              <span className="text-sm font-bold text-slate-600 uppercase tracking-wide">
                {isProcessing ? 'Processing' : isRecording ? 'Listening' : 'Ready'}
              </span>
            </div>
          </div>
        </header>

        {/* Status Messages */}
        <AnimatePresence mode="wait">
          {error && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="bg-red-50 text-red-700 border border-red-200 p-4 rounded-xl flex items-center gap-3">
              <span className="font-bold">{error}</span>
            </motion.div>
          )}
          {successMsg && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="bg-emerald-50 text-emerald-700 border border-emerald-200 p-4 rounded-xl flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              <span className="font-bold text-lg">{successMsg}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Interaction Area */}
        <main className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Left Column: Recording */}
          <div className="md:col-span-4 flex flex-col justify-start items-center clean-card p-8 relative min-h-[400px]">
            
            <div className="relative flex justify-center items-center mt-8 mb-10 w-full">
              <AnimatePresence>
                {isRecording && (
                  <motion.div 
                    initial={{ scale: 1, opacity: 0 }}
                    animate={{ scale: 1.4, opacity: [0, 0.4, 0] }}
                    exit={{ opacity: 0 }}
                    transition={{ repeat: Infinity, duration: 1.5 }}
                    className="absolute z-0 w-32 h-32 bg-[#007bff] rounded-full blur-xl"
                  />
                )}
              </AnimatePresence>

              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isProcessing}
                className={`relative z-10 w-36 h-36 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl border-4 cursor-pointer ${
                  isRecording 
                    ? 'bg-red-50 border-red-100 text-red-500 shadow-red-500/20' 
                    : 'bg-[#007bff] border-blue-400 text-white hover:bg-blue-600 shadow-blue-500/30'
                } ${isProcessing ? 'opacity-50 cursor-not-allowed border-none shadow-none text-slate-500 bg-slate-200' : ''}`}
              >
                {isRecording ? <Square className="w-12 h-12" /> : <Mic className="w-14 h-14" />}
              </button>
            </div>
            
            <div className="text-center w-full min-h-[100px]">
               <AnimatePresence mode="popLayout">
                {isRecording ? (
                  <motion.div key="recording-label" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-col items-center">
                    <h2 className="text-2xl font-bold text-red-500 animate-pulse sinhala mb-2">නතර කරන්න</h2>
                    <p className="text-slate-500 font-medium tracking-wide border px-3 py-1 rounded-full text-xs">Stop Recording</p>
                  </motion.div>
                ) : isProcessing ? (
                  <motion.div key="processing-label" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-col items-center">
                    <h2 className="text-2xl font-bold text-[#007bff] mb-2 flex items-center gap-3">
                      <Loader2 className="animate-spin w-8 h-8" />
                    </h2>
                    <p className="text-slate-500 font-medium tracking-wide">Processing AI Data...</p>
                  </motion.div>
                ) : (
                  <motion.div key="start-label" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-col items-center">
                    <h2 className="text-3xl font-bold text-slate-800 sinhala mb-2">හඬ පටිගත කරන්න</h2>
                    <p className="text-slate-500 font-medium tracking-wide uppercase text-sm border px-3 py-1 rounded-full">Tap Mic to Record Inventory</p>
                  </motion.div>
                )}
               </AnimatePresence>
            </div>

            {transcript && (
              <div className="w-full mt-6 p-4 bg-slate-50 rounded-xl border border-slate-100 text-center">
               <p className="text-slate-600 text-sm font-medium italic">{transcript}</p>
              </div>
            )}
          </div>

          {/* Right Column: Table */}
          <div className="md:col-span-8 flex flex-col clean-card p-6 overflow-hidden min-h-[450px]">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-slate-800 tracking-wide uppercase">Recognized Items</h3>
              <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-sm font-bold">Total: {items.length}</span>
            </div>

            <div className="flex-1 overflow-y-auto rounded-xl border border-slate-200">
               <table className="data-table">
                 <thead className="sticky top-0 z-10">
                   <tr>
                     <th className="w-12 text-center rounded-tl-xl border-t-0 border-l-0">#</th>
                     <th className="border-t-0">අයිතමයේ නම (Item)</th>
                     <th className="border-t-0">වර්ගය (Category)</th>
                     <th className="border-t-0">ඒකකය (Unit)</th>
                     <th className="text-right pr-8 border-t-0">ප්‍රමාණය (Qty)</th>
                     <th className="w-16 text-center rounded-tr-xl border-t-0 border-r-0">Delete</th>
                   </tr>
                 </thead>
                 <tbody>
                   <AnimatePresence>
                     {items.length === 0 && (
                       <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                         <td colSpan={6} className="text-center text-slate-400 py-16 text-lg font-medium border-b-0">
                           No items captured yet.
                         </td>
                       </motion.tr>
                     )}
                     {items.map((item, idx) => (
                       <motion.tr 
                         key={item.id}
                         initial={{ opacity: 0, backgroundColor: "#f0fdfa" }}
                         animate={{ opacity: 1, backgroundColor: "#ffffff" }}
                         exit={{ opacity: 0, x: -20 }}
                         transition={{ duration: 0.3 }}
                         className="hover:bg-slate-50 transition-colors"
                       >
                         <td className="text-center text-slate-400 text-sm">{idx + 1}</td>
                         <td className="w-[30%]">
                           <div className="sinhala text-slate-900">{item.name}</div>
                         </td>
                         <td className="text-slate-500 font-medium text-sm">{item.category}</td>
                         <td className="text-slate-500 font-medium">{item.unit}</td>
                         <td className="text-right pr-8">
                           <span className="text-2xl font-black text-[#007bff]">{item.quantity}</span>
                         </td>
                         <td className="text-center">
                           <button 
                             onClick={() => removeItem(item.id)}
                             className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-3 rounded-full transition-all cursor-pointer"
                           >
                             <Trash2 className="w-5 h-5" />
                           </button>
                         </td>
                       </motion.tr>
                     ))}
                   </AnimatePresence>
                 </tbody>
               </table>
            </div>
            
            {/* Action Buttons */}
            <div className="mt-6 flex flex-col sm:flex-row gap-4 justify-end">
              <button 
                onClick={handleMagicFill}
                disabled={items.length === 0}
                className="px-6 py-4 border-2 border-[#007bff] text-[#007bff] font-bold text-lg rounded-xl flex items-center justify-center gap-3 hover:bg-blue-50 transition-all disabled:opacity-40 disabled:cursor-not-allowed w-full sm:w-auto cursor-pointer"
              >
                <Wand2 className="w-6 h-6" />
                Magic Fill Website
              </button>
              
              <button 
                onClick={handleSync}
                disabled={items.length === 0}
                className="px-8 py-4 bg-[#007bff] text-white font-bold text-xl rounded-xl shadow-lg shadow-blue-500/30 flex items-center justify-center gap-3 hover:bg-blue-600 transition-all disabled:opacity-40 disabled:cursor-not-allowed w-full sm:w-auto cursor-pointer"
              >
                <Save className="w-6 h-6" />
                <span className="sinhala">සුරකින්න (Save)</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
