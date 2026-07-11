import React from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { BarChart3, PieChart as PieIcon } from "lucide-react";

interface Registration {
  id: number;
  school_type: string;
  region: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
}

export default function DashboardCharts({ data }: { data: Registration[] }) {
  // 1. Process School Type distribution
  const schoolTypesCount = data.reduce(
    (acc, item) => {
      const type = item.school_type.includes("Davlat") ? "Davlat maktabi" : "Xususiy maktab";
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    },
    { "Davlat maktabi": 0, "Xususiy maktab": 0 } as Record<string, number>
  );

  const schoolTypeData = Object.entries(schoolTypesCount).map(([name, value]) => ({
    name,
    value,
  }));

  // Colors for Pie Chart - Organic Olive and Warm Linen
  const COLORS = ["#5a5a40", "#d1d1c1"];

  // 2. Process Region distribution
  const regionCounts = data.reduce((acc, item) => {
    const region = item.region || "Noma'lum";
    acc[region] = (acc[region] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const regionData = Object.entries(regionCounts)
    .map(([name, count]) => ({
      name: name.replace(" viloyati", "").replace(" shahri", ""),
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6); // Top 6 regions

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="dashboard-charts">
      {/* Region Distribution Chart */}
      <div className="bg-white border border-[#e5e5df] p-6 rounded-3xl flex flex-col justify-between shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 className="h-4.5 w-4.5 text-[#5a5a40]" />
            <h4 className="text-[#1a1a1a] font-serif font-bold text-sm">Viloyatlar bo'yicha taqsimot</h4>
          </div>
          <p className="text-[#5a5a40]/70 text-xs mb-6">Arizalarning viloyatlar kesimidagi tahlili (Top 6)</p>
        </div>

        <div className="h-56 w-full">
          {regionData.length === 0 ? (
            <div className="h-full flex items-center justify-center border border-dashed border-[#e5e5df] rounded-2xl text-[#5a5a40]/60 text-xs font-semibold bg-[#f9f9f5]">
              Tahlil qilish uchun arizalar yetarli emas
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={regionData} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                <XAxis dataKey="name" stroke="#8a8a78" fontSize={10} tickLine={false} />
                <YAxis stroke="#8a8a78" fontSize={10} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#ffffff", borderColor: "#e5e5df", borderRadius: "12px", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }}
                  labelStyle={{ color: "#1a1a1a", fontWeight: 700, fontSize: "11px", fontFamily: "Lora, serif" }}
                  itemStyle={{ color: "#5a5a40", fontSize: "11px", fontWeight: 600 }}
                />
                <Bar dataKey="count" fill="#5a5a40" radius={[4, 4, 0, 0]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* School Type Chart */}
      <div className="bg-white border border-[#e5e5df] p-6 rounded-3xl flex flex-col justify-between shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <PieIcon className="h-4.5 w-4.5 text-[#5a5a40]" />
            <h4 className="text-[#1a1a1a] font-serif font-bold text-sm">Maktab turi ulushi</h4>
          </div>
          <p className="text-[#5a5a40]/70 text-xs mb-6">Davlat va Xususiy maktablar nisbati</p>
        </div>

        <div className="h-56 w-full flex flex-col sm:flex-row items-center justify-center gap-6">
          {data.length === 0 ? (
            <div className="h-full w-full flex items-center justify-center border border-dashed border-[#e5e5df] rounded-2xl text-[#5a5a40]/60 text-xs font-semibold bg-[#f9f9f5]">
              Tahlil qilish uchun arizalar yetarli emas
            </div>
          ) : (
            <>
              <div className="h-44 w-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={schoolTypeData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={65}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {schoolTypeData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: "#ffffff", borderColor: "#e5e5df", borderRadius: "12px", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }}
                      itemStyle={{ fontSize: "11px", color: "#1a1a1a", fontWeight: 600 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Legends Custom */}
              <div className="flex flex-col gap-4">
                <div className="flex items-start gap-2.5">
                  <div className="h-3 w-3 rounded-full bg-[#5a5a40] mt-1 shrink-0" />
                  <div>
                    <span className="text-[#5a5a40]/80 text-xs block font-bold">🏫 Davlat maktablari</span>
                    <span className="text-[#1a1a1a] font-serif font-bold text-base block mt-0.5">
                      {schoolTypesCount["Davlat maktabi"]} ta ({data.length > 0 ? Math.round((schoolTypesCount["Davlat maktabi"] / data.length) * 100) : 0}%)
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="h-3 w-3 rounded-full bg-[#d1d1c1] mt-1 shrink-0" />
                  <div>
                    <span className="text-[#5a5a40]/80 text-xs block font-bold">🏢 Xususiy maktablar</span>
                    <span className="text-[#1a1a1a] font-serif font-bold text-base block mt-0.5">
                      {schoolTypesCount["Xususiy maktab"]} ta ({data.length > 0 ? Math.round((schoolTypesCount["Xususiy maktab"] / data.length) * 100) : 0}%)
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
