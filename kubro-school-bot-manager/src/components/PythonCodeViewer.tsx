import React, { useState } from "react";
import { PYTHON_BOT_FILES, PythonFile } from "../data/pythonCode";
import { Folder, FileCode, Copy, Check, Terminal, FileCheck } from "lucide-react";

export default function PythonCodeViewer() {
  const [selectedFile, setSelectedFile] = useState<PythonFile>(PYTHON_BOT_FILES[0]);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const handleCopyFile = (file: PythonFile, index: number) => {
    navigator.clipboard.writeText(file.code);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleCopyAll = () => {
    const combinedCode = PYTHON_BOT_FILES.map(
      (f) => `# ==========================================\n# FILE: ${f.path}\n# ==========================================\n${f.code}\n`
    ).join("\n");
    navigator.clipboard.writeText(combinedCode);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  return (
    <div className="bg-white border border-[#e5e5df] rounded-3xl overflow-hidden shadow-sm" id="python-code-viewer">
      {/* Header */}
      <div className="bg-[#f9f9f5] px-6 py-4 border-b border-[#e5e5df] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#f5f5f0] border border-[#e5e5df] text-[#5a5a40] rounded-xl">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-[#1a1a1a] font-serif font-bold text-lg">Python aiogram 3.x Bot Kodu</h3>
            <p className="text-[#5a5a40]/70 text-xs font-semibold">Production darajasidagi modulli bot loyihasi</p>
          </div>
        </div>
        <button
          onClick={handleCopyAll}
          className="flex items-center gap-2 px-5 py-2.5 bg-[#5a5a40] hover:bg-[#6b6b52] active:scale-[0.98] transition text-white text-xs font-bold rounded-full shadow-sm cursor-pointer"
        >
          {copiedAll ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedAll ? "Barchasi nusxalandi!" : "Butun loyihani nusxalash"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 h-[550px]">
        {/* File Tree Sidebar */}
        <div className="lg:col-span-4 bg-[#f9f9f5] border-r border-[#e5e5df] p-4 overflow-y-auto flex flex-col gap-4">
          <div>
            <div className="flex items-center gap-1.5 px-2 py-1 text-[#5a5a40] text-xs font-bold uppercase tracking-wider mb-2">
              <Folder className="h-3.5 w-3.5 text-[#5a5a40]" />
              <span>kubro_school_bot/</span>
            </div>
            
            <div className="flex flex-col gap-1">
              {PYTHON_BOT_FILES.map((file, idx) => {
                const isSelected = selectedFile.path === file.path;
                const isNested = file.path.includes("/");
                
                return (
                  <button
                    key={file.path}
                    onClick={() => setSelectedFile(file)}
                    className={`flex items-center justify-between text-left px-3 py-2 rounded-xl text-xs transition font-bold cursor-pointer group ${
                      isSelected
                        ? "bg-[#5a5a40]/10 text-[#5a5a40] border-l-3 border-[#5a5a40]"
                        : "text-[#5a5a40]/80 hover:bg-[#f5f5f0]/50 hover:text-[#1a1a1a]"
                    } ${isNested ? "ml-4" : ""}`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileCode className={`h-4 w-4 shrink-0 ${isSelected ? "text-[#5a5a40]" : "text-[#8a8a78] group-hover:text-[#5a5a40]/80"}`} />
                      <span className="truncate">{file.path}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-auto p-4 bg-white rounded-2xl border border-[#e5e5df] shadow-xs">
            <div className="flex items-start gap-2.5">
              <FileCheck className="h-4.5 w-4.5 text-[#5a5a40] shrink-0 mt-0.5" />
              <div>
                <span className="text-[#1a1a1a] text-xs font-bold block">Fayl tavsifi:</span>
                <span className="text-[#5a5a40]/80 text-xs block mt-1 leading-relaxed font-medium">
                  {selectedFile.description}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Code Content & Editor */}
        <div className="lg:col-span-8 flex flex-col bg-[#1a1a1a] overflow-hidden relative">
          <div className="bg-[#242420] px-4 py-2.5 border-b border-black/30 flex items-center justify-between">
            <span className="text-[#d1d1c1] font-mono text-xs">{selectedFile.path}</span>
            <button
              onClick={() => handleCopyFile(selectedFile, PYTHON_BOT_FILES.indexOf(selectedFile))}
              className="p-1.5 text-[#8a8a78] hover:text-white hover:bg-white/10 rounded-md transition cursor-pointer"
              title="Kodni nusxalash"
            >
              {copiedIndex === PYTHON_BOT_FILES.indexOf(selectedFile) ? (
                <Check className="h-4 w-4 text-[#effdde]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>
          
          <div className="flex-1 overflow-auto p-5 font-mono text-xs leading-relaxed text-[#d1d1c1] selection:bg-[#5a5a40]/45">
            <pre className="whitespace-pre">{selectedFile.code}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
