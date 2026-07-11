import React, { useState } from "react";
import { Search, Eye, Check, X, Trash2, Calendar, User, Phone, MapPin, School, ExternalLink, ShieldCheck } from "lucide-react";

interface Registration {
  id: number;
  telegram_id?: string | number;
  username?: string;
  displayName: string;
  school_type: string;
  school_name: string;
  region: string;
  district: string;
  phone: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
  source: "telegram" | "simulator";
}

interface RegistrationsListProps {
  data: Registration[];
  onUpdateStatus: (id: number, status: "APPROVED" | "REJECTED" | "PENDING") => void;
  onDelete: (id: number) => void;
}

export default function RegistrationsList({ data, onUpdateStatus, onDelete }: RegistrationsListProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [selectedReg, setSelectedReg] = useState<Registration | null>(null);

  // Filter registrations
  const filteredData = data.filter((item) => {
    const searchLower = (searchTerm || "").toLowerCase();
    const matchesSearch =
      (item.displayName || "").toLowerCase().includes(searchLower) ||
      (item.school_name || "").toLowerCase().includes(searchLower) ||
      (item.phone || "").toLowerCase().includes(searchLower) ||
      (item.district || "").toLowerCase().includes(searchLower) ||
      (item.region || "").toLowerCase().includes(searchLower);

    const matchesStatus = statusFilter === "ALL" || item.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="bg-white border border-[#e5e5df] rounded-3xl overflow-hidden shadow-sm" id="registrations-list">
      {/* Filters and Search Header */}
      <div className="p-6 border-b border-[#e5e5df] flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map((filter) => {
            const labels = {
              ALL: "Barchasi",
              PENDING: "Kutilmoqda",
              APPROVED: "Tasdiqlangan",
              REJECTED: "Rad etilgan",
            };
            const counts = {
              ALL: data.length,
              PENDING: data.filter((d) => d.status === "PENDING").length,
              APPROVED: data.filter((d) => d.status === "APPROVED").length,
              REJECTED: data.filter((d) => d.status === "REJECTED").length,
            };

            const isActive = statusFilter === filter;
            return (
              <button
                key={filter}
                onClick={() => setStatusFilter(filter)}
                className={`px-3.5 py-1.8 rounded-full text-xs font-semibold transition cursor-pointer ${
                  isActive
                    ? "bg-[#5a5a40] text-white shadow-sm"
                    : "bg-[#f5f5f0] border border-[#e5e5df] text-[#5a5a40] hover:text-[#1a1a1a] hover:bg-[#e5e5df]/40"
                }`}
              >
                {labels[filter]} ({counts[filter]})
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-3.2 h-3.5 w-3.5 text-[#5a5a40]/60" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Qidirish (ism, maktab, telefon...)"
            className="w-full bg-white border border-[#d1d1c1] rounded-2xl pl-10 pr-4 py-2.5 text-xs text-[#2c2c2c] focus:outline-none focus:border-[#5a5a40] focus:ring-1 focus:ring-[#5a5a40] transition placeholder:text-gray-400"
          />
        </div>
      </div>

      {/* Table Screen */}
      <div className="overflow-x-auto">
        {filteredData.length === 0 ? (
          <div className="p-12 text-center text-[#5a5a40]/60 text-xs font-medium">
            Arizalar mavjud emas yoki qidiruvga mos kelmadi.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e5e5df] bg-[#f9f9f5]">
                <th className="p-4 text-[#5a5a40] font-bold text-xs uppercase tracking-wider">Ariza Beruvchi</th>
                <th className="p-4 text-[#5a5a40] font-bold text-xs uppercase tracking-wider">Maktab Turi & Nomi</th>
                <th className="p-4 text-[#5a5a40] font-bold text-xs uppercase tracking-wider">Hudud</th>
                <th className="p-4 text-[#5a5a40] font-bold text-xs uppercase tracking-wider">Telefon</th>
                <th className="p-4 text-[#5a5a40] font-bold text-xs uppercase tracking-wider">Holat</th>
                <th className="p-4 text-[#5a5a40] font-bold text-xs uppercase tracking-wider">Kanal/Manba</th>
                <th className="p-4 text-[#5a5a40] font-bold text-xs uppercase tracking-wider text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e5df]/60">
              {filteredData.map((reg, index) => (
                <tr key={reg.id ? `reg-${reg.id}` : `reg-index-${index}`} className="hover:bg-[#f9f9f5] transition group">
                  {/* Name */}
                  <td className="p-4">
                    <div>
                      <span className="text-[#1a1a1a] text-sm font-serif font-bold block">
                        {reg.displayName}
                      </span>
                      <span className="text-[#5a5a40]/70 text-xs block font-mono mt-0.5">
                        {reg.username && reg.username !== "Mavjud emas" ? reg.username : `ID: ${reg.telegram_id || "sim"}`}
                      </span>
                    </div>
                  </td>

                  {/* School */}
                  <td className="p-4">
                    <div>
                      <span className="text-[#2c2c2c] text-xs block font-semibold">
                        {reg.school_name}
                      </span>
                      <span className="text-[#5a5a40]/60 text-[10px] uppercase tracking-wider block font-bold mt-0.5">
                        {reg.school_type}
                      </span>
                    </div>
                  </td>

                  {/* Region */}
                  <td className="p-4">
                    <div>
                      <span className="text-[#2c2c2c] text-xs block font-medium">
                        {reg.region}
                      </span>
                      <span className="text-[#5a5a40]/60 text-[10px] block font-bold mt-0.5">
                        {reg.district}
                      </span>
                    </div>
                  </td>

                  {/* Phone */}
                  <td className="p-4 text-[#2c2c2c] text-xs font-mono">
                    {reg.phone}
                  </td>

                  {/* Status Badge */}
                  <td className="p-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold border ${
                        reg.status === "APPROVED"
                          ? "bg-[#f2f6f3] text-[#4e6e50] border-[#e2ece5]"
                          : reg.status === "REJECTED"
                            ? "bg-[#fbf3f2] text-[#9c524c] border-[#f6e5e4]"
                            : "bg-[#fcf9f2] text-[#b8860b] border-[#f5eeda]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          reg.status === "APPROVED"
                            ? "bg-[#4e6e50]"
                            : reg.status === "REJECTED"
                              ? "bg-[#9c524c]"
                              : "bg-[#b8860b]"
                        }`}
                      />
                      {reg.status === "APPROVED"
                        ? "Tasdiqlangan"
                        : reg.status === "REJECTED"
                          ? "Rad etilgan"
                          : "Kutilmoqda"}
                    </span>
                  </td>

                  {/* Source */}
                  <td className="p-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                        reg.source === "telegram"
                          ? "bg-[#eef2f6] text-[#2c5282] border-[#d3e2f2]"
                          : "bg-[#f5f5f0] text-[#5a5a40] border-[#e5e5df]"
                      }`}
                    >
                      {reg.source === "telegram" ? "Telegram Bot" : "Simulator"}
                    </span>
                  </td>

                  {/* Actions */}
                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => setSelectedReg(reg)}
                        className="p-1.5 text-[#5a5a40]/70 hover:text-[#5a5a40] hover:bg-[#f5f5f0] rounded-lg transition cursor-pointer"
                        title="Ko'rish"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      {reg.status === "PENDING" && (
                        <>
                          <button
                            onClick={() => onUpdateStatus(reg.id, "APPROVED")}
                            className="p-1.5 text-[#5a5a40]/70 hover:text-[#4e6e50] hover:bg-[#f2f6f3] rounded-lg transition cursor-pointer"
                            title="Tasdiqlash"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => onUpdateStatus(reg.id, "REJECTED")}
                            className="p-1.5 text-[#5a5a40]/70 hover:text-[#9c524c] hover:bg-[#fbf3f2] rounded-lg transition cursor-pointer"
                            title="Rad etish"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      )}

                      <button
                        onClick={() => onDelete(reg.id)}
                        className="p-1.5 text-[#5a5a40]/50 hover:text-[#9c524c] hover:bg-[#fbf3f2] rounded-lg opacity-40 group-hover:opacity-100 transition cursor-pointer"
                        title="O'chirish"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Details Dialog Modal */}
      {selectedReg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-[#e5e5df] rounded-3xl overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-[#f9f9f5] px-6 py-4 border-b border-[#e5e5df] flex items-center justify-between">
              <h3 className="text-[#1a1a1a] font-serif font-bold text-base">Ariza Batafsil Ma'lumotlari</h3>
              <button
                onClick={() => setSelectedReg(null)}
                className="p-1 text-[#5a5a40]/70 hover:text-[#5a5a40] hover:bg-[#f5f5f0] rounded-lg transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3 pb-4 border-b border-[#e5e5df]">
                <div className="h-12 w-12 bg-[#f5f5f0] border border-[#e5e5df] text-[#5a5a40] rounded-full flex items-center justify-center font-bold text-lg">
                  {selectedReg.displayName?.[0] || "?"}
                </div>
                <div>
                  <h4 className="text-[#1a1a1a] font-serif font-bold text-base">{selectedReg.displayName}</h4>
                  <span className="text-[#5a5a40]/70 text-xs block font-mono">
                    {selectedReg.username && selectedReg.username !== "Mavjud emas" ? selectedReg.username : `ID: ${selectedReg.telegram_id || "sinov"}`}
                  </span>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div className="flex items-start gap-3">
                  <School className="h-4.5 w-4.5 text-[#5a5a40] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#5a5a40]/70 block font-bold uppercase tracking-wider text-[10px]">Maktab va Turi:</span>
                    <span className="text-[#2c2c2c] block font-semibold mt-1 text-sm">{selectedReg.school_name} ({selectedReg.school_type})</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin className="h-4.5 w-4.5 text-[#5a5a40] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#5a5a40]/70 block font-bold uppercase tracking-wider text-[10px]">Manzil (Viloyat & Tuman):</span>
                    <span className="text-[#2c2c2c] block font-semibold mt-1 text-sm">{selectedReg.region}, {selectedReg.district}</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Phone className="h-4.5 w-4.5 text-[#5a5a40] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#5a5a40]/70 block font-bold uppercase tracking-wider text-[10px]">Telefon raqami:</span>
                    <span className="text-[#2c2c2c] block font-mono font-semibold mt-1 text-sm">{selectedReg.phone}</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Calendar className="h-4.5 w-4.5 text-[#5a5a40] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#5a5a40]/70 block font-bold uppercase tracking-wider text-[10px]">Yuborilgan sana:</span>
                    <span className="text-[#2c2c2c] block font-mono font-semibold mt-1 text-sm">{selectedReg.created_at}</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <ShieldCheck className="h-4.5 w-4.5 text-[#5a5a40] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#5a5a40]/70 block font-bold uppercase tracking-wider text-[10px]">Ariza holati:</span>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.2 rounded-full text-[10px] font-bold border mt-1.5 ${
                      selectedReg.status === "APPROVED"
                        ? "bg-[#f2f6f3] text-[#4e6e50] border-[#e2ece5]"
                        : selectedReg.status === "REJECTED"
                          ? "bg-[#fbf3f2] text-[#9c524c] border-[#f6e5e4]"
                          : "bg-[#fcf9f2] text-[#b8860b] border-[#f5eeda]"
                    }`}>
                      {selectedReg.status === "APPROVED" ? "Tasdiqlangan" : selectedReg.status === "REJECTED" ? "Rad etilgan" : "Kutilmoqda"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="bg-[#f9f9f5] px-6 py-4 border-t border-[#e5e5df] flex justify-end gap-2.5">
              {selectedReg.status === "PENDING" && (
                <>
                  <button
                    onClick={() => {
                      onUpdateStatus(selectedReg.id, "REJECTED");
                      setSelectedReg(null);
                    }}
                    className="px-4 py-2 bg-[#fbf3f2] hover:bg-[#f6e5e4] border border-[#f6e5e4] text-[#9c524c] text-xs font-semibold rounded-full transition cursor-pointer"
                  >
                    Rad etish
                  </button>
                  <button
                    onClick={() => {
                      onUpdateStatus(selectedReg.id, "APPROVED");
                      setSelectedReg(null);
                    }}
                    className="px-5 py-2 bg-[#5a5a40] hover:bg-[#6b6b52] text-white text-xs font-semibold rounded-full shadow-sm transition cursor-pointer"
                  >
                    Tasdiqlash
                  </button>
                </>
              )}
              {selectedReg.username && selectedReg.username !== "Mavjud emas" && (
                <a
                  href={`https://t.me/${selectedReg.username.replace("@", "")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-5 py-2 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-semibold rounded-full shadow-sm transition flex items-center gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Telegram Chat
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
