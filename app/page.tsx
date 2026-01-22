"use client"
import { useEffect, useState, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import { 
  LayoutGrid, Users, Calendar, Plus, Trash2, 
  X, ShieldCheck, UserCircle2,
  Briefcase, Clock, ArrowUp, ArrowDown,
  AlertCircle, CheckCircle2, PauseCircle, PlayCircle,
  PieChart, ExternalLink, Crown
} from 'lucide-react';

// 环境变量
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);

// --- 常量定义 ---
const PROJECT_TYPES = ['重大项目', '一般项目'];
const PROJECT_STATUS = {
  running: { label: '正常运行', color: 'text-green-700 bg-green-50 border-green-200', icon: PlayCircle },
  paused: { label: '已暂停', color: 'text-slate-600 bg-slate-100 border-slate-200', icon: PauseCircle },
  completed: { label: '已完成', color: 'text-yellow-700 bg-yellow-50 border-yellow-200', icon: CheckCircle2 },
  overdue: { label: '已逾期', color: 'text-red-700 bg-red-50 border-red-200', icon: AlertCircle },
};

export default function ProfessionalPMSystem() {
  const [activeTab, setActiveTab] = useState<'overview' | 'projects' | 'members'>('overview');
  const [data, setData] = useState<any>({ projects: [], allUsers: [], members: [] });
  const [year, setYear] = useState('2026');
  const [month, setMonth] = useState('1');
  
  // 用于跳转定位
  const projectRefs = useRef<{[key: string]: HTMLDivElement | null}>({});

  useEffect(() => { fetchAllData(); }, [year, month]);

  async function fetchAllData() {
    // 1. 获取项目
    const { data: p } = await supabase.from('projects').select(`
      *, sub_projects(*, assignments(*, users(*)))
    `);
    
    const { data: u } = await supabase.from('users').select('*').order('name');
    
    const { data: m } = await supabase.from('users').select(`
      *, assignments(*, projects(*), sub_projects(*))
    `).order('name');

    // --- 项目排序逻辑 ---
    const sortedProjects = (p || []).sort((a: any, b: any) => {
      const typeScore = (type: string) => type === '重大项目' ? 2 : 1;
      if (typeScore(b.type) !== typeScore(a.type)) return typeScore(b.type) - typeScore(a.type);
      return (b.contract_amount || 0) - (a.contract_amount || 0);
    });

    // --- 子项目排序逻辑 ---
    sortedProjects.forEach((proj: any) => {
      proj.sub_projects.sort((a: any, b: any) => {
        if (a.sort_order !== b.sort_order) return (a.sort_order || 0) - (b.sort_order || 0);
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });
    });

    setData({ projects: sortedProjects, allUsers: u || [], members: m || [] });
  }

  // --- 通用操作 ---
  async function updateField(table: string, id: string, payload: any) {
    const { error } = await supabase.from(table).update(payload).eq('id', id);
    if (error) alert("更新失败: " + error.message);
    else fetchAllData();
  }

  async function deleteItem(table: string, id: string) {
    if (!confirm("确定删除吗？此操作不可恢复。")) return;
    await supabase.from(table).delete().eq('id', id);
    fetchAllData();
  }

  // --- 人员分配 ---
  async function handleAssign(subId: string, projId: string, userId: string, role: 'owner' | 'participant', currentAssigns: any[]) {
    if (!userId) return;
    if (role === 'owner') {
      if (currentAssigns.some(a => a.role === 'owner')) { alert("每个子项目只能有一个专业负责人"); return; }
    }
    if (role === 'participant') {
      if (currentAssigns.filter(a => a.role === 'participant').length >= 3) { alert("每个子项目至多 3 名参与者"); return; }
    }
    await supabase.from('assignments').insert([{
      sub_project_id: subId, project_id: projId, user_id: userId, role: role, progress: 0
    }]);
    fetchAllData();
  }

  async function removeAssign(assignId: string) {
    await supabase.from('assignments').delete().eq('id', assignId);
    fetchAllData();
  }

  // --- 排序 ---
  async function handleSortSubProject(subProjects: any[], index: number, direction: 'up' | 'down') {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === subProjects.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const currentItem = subProjects[index];
    const targetItem = subProjects[targetIndex];
    const currentOrder = currentItem.sort_order || index;
    const targetOrder = targetItem.sort_order || targetIndex;

    await supabase.from('sub_projects').update({ sort_order: targetOrder }).eq('id', currentItem.id);
    await supabase.from('sub_projects').update({ sort_order: currentOrder }).eq('id', targetItem.id);
    fetchAllData();
  }

  // --- 计算 ---
  const calculateSubProgress = (assignments: any[]) => {
    if (!assignments || assignments.length === 0) return 0;
    const total = assignments.reduce((acc, cur) => acc + (cur.progress || 0), 0);
    return Math.round(total / assignments.length);
  };

  const calculateProjectProgress = (subProjects: any[]) => {
    if (!subProjects || subProjects.length === 0) return 0;
    const total = subProjects.reduce((acc, cur) => acc + calculateSubProgress(cur.assignments), 0);
    return Math.round(total / subProjects.length);
  };

  // 甘特图
  const getGanttPosition = (start: string, end: string) => {
    try {
      const sDate = new Date(start);
      const eDate = new Date(end);
      const mStart = new Date(parseInt(year), parseInt(month) - 1, 1);
      const daysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
      
      const offset = (sDate.getTime() - mStart.getTime()) / 86400000;
      const duration = (eDate.getTime() - sDate.getTime()) / 86400000 + 1;
      
      const left = (offset / daysInMonth) * 100;
      const width = (duration / daysInMonth) * 100;

      if (left > 100 || left + width < 0) return null;
      return { 
        left: `${Math.max(0, left)}%`, 
        width: `${Math.min(100 - Math.max(0, left), width + Math.min(0, left))}%` 
      };
    } catch { return null; }
  };

  const getMemberProjects = (userAssignments: any[]) => {
    if (!userAssignments) return [];
    const mStart = new Date(parseInt(year), parseInt(month) - 1, 1).getTime();
    const mEnd = new Date(parseInt(year), parseInt(month), 0).getTime();
    
    const active = userAssignments.filter(as => {
      if (!as.sub_projects) return false;
      const s = new Date(as.sub_projects.start_date).getTime();
      const e = new Date(as.sub_projects.end_date).getTime();
      return s <= mEnd && e >= mStart;
    });

    const grouped: Record<string, { project: any, assignments: any[] }> = {};
    active.forEach(as => {
      const pid = as.projects?.id;
      if (!pid) return;
      if (!grouped[pid]) grouped[pid] = { project: as.projects, assignments: [] };
      grouped[pid].assignments.push(as);
    });
    return Object.values(grouped);
  };

  const daysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();

  const jumpToProject = (id: string) => {
    setActiveTab('projects');
    setTimeout(() => {
      projectRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  return (
    <div className="min-h-screen bg-[#F0F4F8] text-slate-800 font-sans pb-32">
      {/* 顶部导航 */}
      <nav className="bg-white border-b sticky top-0 z-50 px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex bg-slate-100 p-1.5 rounded-xl">
          <button onClick={() => setActiveTab('overview')} className={`px-5 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${activeTab === 'overview' ? 'bg-white shadow text-blue-700' : 'text-slate-500 hover:text-slate-700'}`}><PieChart size={18}/>项目总览</button>
          <button onClick={() => setActiveTab('projects')} className={`px-5 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${activeTab === 'projects' ? 'bg-white shadow text-blue-700' : 'text-slate-500 hover:text-slate-700'}`}><LayoutGrid size={18}/>项目管理</button>
          <button onClick={() => setActiveTab('members')} className={`px-5 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${activeTab === 'members' ? 'bg-white shadow text-blue-700' : 'text-slate-500 hover:text-slate-700'}`}><Users size={18}/>成员分工</button>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 bg-white border px-4 py-2 rounded-xl text-sm shadow-sm">
            <Calendar size={16} className="text-blue-500" />
            <select value={year} onChange={e => setYear(e.target.value)} className="bg-transparent font-bold outline-none cursor-pointer text-base"><option value="2025">2025</option><option value="2026">2026</option></select>
            <span className="text-slate-300">/</span>
            <select value={month} onChange={e => setMonth(e.target.value)} className="bg-transparent font-bold outline-none cursor-pointer text-base">{[...Array(12)].map((_,i)=><option key={i+1} value={i+1}>{i+1}月</option>)}</select>
          </div>
          {activeTab === 'projects' && (
            <button onClick={async () => {
              const name = prompt("项目名称:");
              if (name) await supabase.from('projects').insert([{ name, type: '一般项目', status: 'running', start_date: `${year}-${month}-01`, end_date: `${year}-${month}-28` }]);
              fetchAllData();
            }} className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all flex items-center gap-2"><Plus size={16}/>新建项目</button>
          )}
        </div>
      </nav>

      <main className="max-w-[1600px] mx-auto p-8">
        
        {/* ================= 1. 项目总览 (只读) ================= */}
        {activeTab === 'overview' && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-8 border-b">
              <h2 className="text-2xl font-black text-slate-800 flex items-center gap-3"><PieChart className="text-blue-600"/> 项目运行总览</h2>
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 text-base text-slate-500 font-bold border-b">
                  <th className="px-8 py-5 w-32">序号</th>
                  <th className="px-8 py-5">项目名称</th>
                  <th className="px-8 py-5">项目类型</th>
                  <th className="px-8 py-5">项目经理</th>
                  <th className="px-8 py-5">项目进度</th>
                  <th className="px-8 py-5 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.projects.map((proj: any, idx: number) => {
                  const progress = calculateProjectProgress(proj.sub_projects);
                  return (
                    <tr key={proj.id} className="hover:bg-blue-50/50 transition-colors group cursor-pointer" onClick={() => jumpToProject(proj.id)}>
                      <td className="px-8 py-6 text-slate-400 font-mono font-bold text-xl">{String(idx + 1).padStart(2, '0')}</td>
                      <td className="px-8 py-6 font-bold text-slate-800 text-xl">{proj.name}</td>
                      <td className="px-8 py-6">
                        <span className={`text-base font-bold ${proj.type === '重大项目' ? 'text-purple-700' : 'text-slate-600'}`}>
                          {proj.type}
                        </span>
                      </td>
                      <td className="px-8 py-6 font-bold text-slate-700 text-base">
                        {data.allUsers.find((u:any) => u.id === proj.manager_id)?.name || '-'}
                      </td>
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-3 bg-slate-100 rounded-full w-32 overflow-hidden">
                            <div className="h-full bg-blue-500 rounded-full" style={{width: `${progress}%`}}></div>
                          </div>
                          <span className="font-bold text-blue-600 text-lg">{progress}%</span>
                        </div>
                      </td>
                      <td className="px-8 py-6 text-right">
                        <button className="text-blue-600 hover:text-blue-800 flex items-center gap-1 ml-auto font-bold text-base">
                          详情 <ExternalLink size={16}/>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ================= 2. 项目管理 (可编辑) ================= */}
        {activeTab === 'projects' && (
          <div className="space-y-10">
            {data.projects.map((proj: any, index: number) => {
              const projectProgress = calculateProjectProgress(proj.sub_projects);
              
              return (
                <div 
                  key={proj.id} 
                  ref={(el) => { projectRefs.current[proj.id] = el; }}
                  className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden transition-all hover:shadow-md"
                >
                  {/* --- 项目头部 Dashboard --- */}
                  <div className="p-6 bg-slate-50/60 border-b relative">
                    <button 
                      onClick={() => deleteItem('projects', proj.id)} 
                      className="absolute top-6 right-6 text-slate-300 hover:text-red-500 transition-colors p-2"
                      title="删除整个项目"
                    >
                      <Trash2 size={20}/>
                    </button>

                    <div className="flex flex-col xl:flex-row gap-6 items-start xl:items-center justify-between pr-12">
                      
                      <div className="flex items-start gap-5 flex-1 w-full">
                        <div className="text-4xl font-black text-slate-400 font-mono select-none -mt-1">
                          {String(index + 1).padStart(2, '0')}
                        </div>
                        <div className="space-y-3 flex-1">
                          <input 
                            className="text-2xl font-black bg-transparent border-b border-transparent hover:border-slate-300 outline-none w-full text-slate-900 placeholder-slate-300 transition-colors" 
                            defaultValue={proj.name} 
                            onBlur={e => updateField('projects', proj.id, {name: e.target.value})} 
                          />
                          <div className="flex items-center gap-3 text-sm font-bold text-slate-500">
                            <Clock size={16} className="text-slate-400"/>
                            <input type="date" className="bg-transparent border-none p-0 cursor-pointer hover:text-blue-600 transition-colors" defaultValue={proj.start_date} onChange={e => updateField('projects', proj.id, {start_date: e.target.value})} />
                            <span className="text-slate-300">/</span>
                            <input type="date" className="bg-transparent border-none p-0 cursor-pointer hover:text-blue-600 transition-colors" defaultValue={proj.end_date} onChange={e => updateField('projects', proj.id, {end_date: e.target.value})} />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 w-full xl:w-auto">
                        <div className="bg-white px-3 py-2 rounded-xl border shadow-sm">
                          <label className="text-xs text-slate-400 font-bold mb-1 block">项目类型</label>
                          <select 
                            className={`w-full font-bold outline-none bg-transparent text-sm ${proj.type === '重大项目' ? 'text-purple-600' : 'text-slate-700'}`}
                            value={proj.type || '一般项目'}
                            onChange={e => updateField('projects', proj.id, {type: e.target.value})}
                          >
                            {PROJECT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>

                        <div className="bg-white px-3 py-2 rounded-xl border shadow-sm">
                          <label className="text-xs text-slate-400 font-bold mb-1 block">项目经理</label>
                          <select 
                            className="w-full font-bold outline-none bg-transparent text-sm text-slate-700"
                            value={proj.manager_id || ''}
                            onChange={e => updateField('projects', proj.id, {manager_id: e.target.value})}
                          >
                            <option value="">未指定</option>
                            {data.allUsers.map((u:any) => <option key={u.id} value={u.id}>{u.name}</option>)}
                          </select>
                        </div>

                        <div className={`px-3 py-2 rounded-xl border shadow-sm ${PROJECT_STATUS[proj.status as keyof typeof PROJECT_STATUS]?.color || 'bg-white'}`}>
                          <label className="text-xs opacity-70 font-bold mb-1 block">项目状态</label>
                          <select 
                            className="w-full font-black outline-none bg-transparent cursor-pointer text-sm"
                            value={proj.status || 'running'}
                            onChange={e => updateField('projects', proj.id, {status: e.target.value})}
                          >
                            {Object.entries(PROJECT_STATUS).map(([key, val]) => (
                              <option key={key} value={key}>{val.label}</option>
                            ))}
                          </select>
                        </div>

                        <div className="bg-white px-3 py-2 rounded-xl border shadow-sm flex flex-col justify-center">
                          <label className="text-xs text-slate-400 font-bold mb-1 block">总进度</label>
                          <div className="flex items-center gap-2 text-blue-600">
                             <div className="font-black text-lg">{projectProgress}%</div>
                          </div>
                        </div>

                        <div className="bg-white px-3 py-2 rounded-xl border shadow-sm">
                          <label className="text-xs text-slate-400 font-bold mb-1 block">合同额 (万元)</label>
                          <div className="flex items-center gap-1">
                            <span className="text-slate-400 font-serif">¥</span>
                            <input 
                              type="number"
                              className="w-full font-black outline-none bg-transparent text-slate-800 text-lg"
                              defaultValue={proj.contract_amount}
                              placeholder="0"
                              onBlur={e => updateField('projects', proj.id, {contract_amount: e.target.value})}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* --- 子项目表格 --- */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-white text-xs text-slate-400 font-bold border-b">
                          <th className="px-6 py-4 w-[20%]">专业任务</th>
                          <th className="px-6 py-4 w-[15%]">工作计划</th>
                          <th className="px-6 py-4 w-[10%]">状态</th>
                          <th className="px-6 py-4 w-[10%]">进度</th>
                          <th className="px-6 py-4 w-[15%]">专业负责人 <span className="text-[10px] font-normal opacity-70">(1人)</span></th>
                          <th className="px-6 py-4 w-[20%]">参与者 <span className="text-[10px] font-normal opacity-70">(至多3人)</span></th>
                          <th className="px-6 py-4 w-[10%] text-center">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {proj.sub_projects?.map((sub: any, subIdx: number) => {
                          const calculatedProgress = calculateSubProgress(sub.assignments);
                          const owner = sub.assignments?.find((a:any) => a.role === 'owner');
                          const participants = sub.assignments?.filter((a:any) => a.role === 'participant') || [];

                          return (
                            <tr key={sub.id} className="group hover:bg-slate-50/80 transition-colors">
                              <td className="px-6 py-4">
                                <input 
                                  className="font-bold text-slate-700 bg-transparent outline-none text-base w-full border-b border-transparent focus:border-blue-300" 
                                  defaultValue={sub.name} 
                                  onBlur={e => updateField('sub_projects', sub.id, {name: e.target.value})} 
                                />
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex flex-col gap-1 text-sm font-bold text-slate-500">
                                  <input type="date" className="bg-transparent border-none p-0 cursor-pointer hover:text-blue-600" defaultValue={sub.start_date} onChange={e => updateField('sub_projects', sub.id, {start_date: e.target.value})} />
                                  <input type="date" className="bg-transparent border-none p-0 cursor-pointer hover:text-blue-600" defaultValue={sub.end_date} onChange={e => updateField('sub_projects', sub.id, {end_date: e.target.value})} />
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <select 
                                  className={`text-xs border-none rounded px-2 py-1 font-bold outline-none cursor-pointer w-full appearance-none ${PROJECT_STATUS[sub.status as keyof typeof PROJECT_STATUS]?.color || 'bg-slate-100 text-slate-500'}`}
                                  value={sub.status || 'running'}
                                  onChange={e => updateField('sub_projects', sub.id, {status: e.target.value})}
                                >
                                  {Object.entries(PROJECT_STATUS).map(([key, val]) => (
                                    <option key={key} value={key}>{val.label}</option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                    <div className={`h-full rounded-full ${calculatedProgress >= 100 ? 'bg-green-500' : 'bg-blue-500'}`} style={{width: `${calculatedProgress}%`}}></div>
                                  </div>
                                  <span className="text-sm font-bold text-slate-600">{calculatedProgress}%</span>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                {owner ? (
                                  <div className="flex items-center gap-2 bg-orange-50 text-orange-700 px-3 py-1.5 rounded-lg border border-orange-100 w-fit">
                                    <ShieldCheck size={14}/>
                                    <span className="text-sm font-bold">{owner.users?.name}</span>
                                    <button onClick={() => removeAssign(owner.id)} className="hover:text-red-500 ml-1"><X size={14}/></button>
                                  </div>
                                ) : (
                                  <select 
                                    className="text-xs bg-white border border-dashed border-slate-300 rounded px-2 py-1.5 text-slate-400 outline-none hover:border-blue-400 hover:text-blue-500 cursor-pointer transition-colors"
                                    onChange={e => { handleAssign(sub.id, proj.id, e.target.value, 'owner', sub.assignments); e.target.value = ""; }}
                                  >
                                    <option value="">+ 选择负责人</option>
                                    {data.allUsers.map((u:any) => <option key={u.id} value={u.id}>{u.name}</option>)}
                                  </select>
                                )}
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex flex-wrap gap-2 mb-2">
                                  {participants.map((p: any) => (
                                    <div key={p.id} className="flex items-center gap-1.5 bg-blue-50 text-blue-700 px-2 py-1 rounded-md border border-blue-100">
                                      <UserCircle2 size={12}/>
                                      <span className="text-xs font-bold">{p.users?.name}</span>
                                      <button onClick={() => removeAssign(p.id)} className="hover:text-red-500"><X size={12}/></button>
                                    </div>
                                  ))}
                                </div>
                                {participants.length < 3 && (
                                  <select 
                                    className="text-xs bg-transparent text-slate-400 outline-none hover:text-blue-500 cursor-pointer font-bold"
                                    onChange={e => { handleAssign(sub.id, proj.id, e.target.value, 'participant', sub.assignments); e.target.value = ""; }}
                                  >
                                    <option value="">+ 添加参与者</option>
                                    {data.allUsers.map((u:any) => <option key={u.id} value={u.id}>{u.name}</option>)}
                                  </select>
                                )}
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center justify-center gap-2">
                                  <div className="flex flex-col gap-1">
                                    <button onClick={() => handleSortSubProject(proj.sub_projects, subIdx, 'up')} className="text-slate-300 hover:text-blue-600 disabled:opacity-30" disabled={subIdx === 0}><ArrowUp size={14}/></button>
                                    <button onClick={() => handleSortSubProject(proj.sub_projects, subIdx, 'down')} className="text-slate-300 hover:text-blue-600 disabled:opacity-30" disabled={subIdx === proj.sub_projects.length - 1}><ArrowDown size={14}/></button>
                                  </div>
                                  <button onClick={() => deleteItem('sub_projects', sub.id)} className="w-8 h-8 flex items-center justify-center rounded-lg bg-red-50 text-red-500 hover:bg-red-600 hover:text-white transition-all shadow-sm"><Trash2 size={16}/></button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        <tr>
                          <td colSpan={7} className="px-6 py-4 bg-slate-50/30 border-t border-dashed">
                            <button onClick={async () => {
                              const name = prompt("输入任务名称:");
                              if (name) {
                                const maxOrder = proj.sub_projects.length > 0 ? Math.max(...proj.sub_projects.map((s:any) => s.sort_order || 0)) : 0;
                                await supabase.from('sub_projects').insert([{ 
                                  project_id: proj.id, 
                                  name, 
                                  status: 'running', 
                                  start_date: `${year}-${month}-01`, 
                                  end_date: `${year}-${month}-15`,
                                  sort_order: maxOrder + 1 
                                }]);
                                fetchAllData();
                              }
                            }} className="w-full py-2 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 font-bold hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all flex items-center justify-center gap-2">
                              <Plus size={18}/> 添加专业任务
                            </button>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* --- 甘特图 --- */}
                  <div className="p-6 bg-slate-50 border-t">
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                        <Calendar size={14} /> {month}月 进度甘特图
                      </h4>
                    </div>
                    <div className="border rounded-xl bg-white shadow-sm overflow-hidden">
                      <div className="flex border-b bg-slate-50 text-[10px] text-slate-400 font-mono font-bold">
                        {[...Array(daysInMonth)].map((_, i) => (
                          <div key={i} className="flex-1 text-center py-1.5 border-r border-slate-100 last:border-none">{i + 1}</div>
                        ))}
                      </div>
                      <div className="relative py-4 min-h-[80px]">
                        <div className="absolute inset-0 flex pointer-events-none">
                          {[...Array(daysInMonth)].map((_, i) => (
                            <div key={i} className="flex-1 border-r border-slate-50 last:border-none"></div>
                          ))}
                        </div>
                        <div className="space-y-3 px-0.5 relative z-10">
                          {proj.sub_projects?.map((sub: any) => {
                            const style = getGanttPosition(sub.start_date, sub.end_date);
                            const calculatedProgress = calculateSubProgress(sub.assignments);
                            return style ? (
                              <div key={sub.id} className="relative h-6 group">
                                <div className={`absolute h-5 rounded-md shadow-sm flex items-center px-3 text-[10px] font-bold text-white transition-all hover:scale-[1.01] cursor-default overflow-hidden whitespace-nowrap ${sub.status === 'completed' ? 'bg-yellow-500' : sub.status === 'overdue' ? 'bg-red-500' : 'bg-blue-500'}`} style={style}>
                                  {sub.name} ({calculatedProgress}%)
                                </div>
                              </div>
                            ) : null;
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ================= 3. 成员分工 ================= */}
        {activeTab === 'members' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {data.members.map((user: any) => {
              const memberProjects = getMemberProjects(user.assignments);
              if (memberProjects.length === 0) return null;

              return (
                <div key={user.id} className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm hover:shadow-lg transition-all">
                  <div className="flex items-center gap-5 mb-6 border-b pb-6">
                    <div className="w-14 h-14 bg-slate-800 text-white rounded-2xl flex items-center justify-center text-2xl font-black shadow-lg shadow-slate-200">
                      {user.name[0]}
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-slate-800">{user.name}</h2>
                      <div className="text-sm text-slate-500 font-bold mt-1">本月参与 {memberProjects.length} 个项目</div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    {memberProjects.map((group: any) => {
                      const isManager = group.project.manager_id === user.id;
                      return (
                        <div key={group.project.id} className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
                          <div className="px-5 py-3 bg-white border-b flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-black text-slate-800 truncate max-w-[160px]">{group.project.name}</span>
                              {isManager ? (
                                <span className="bg-purple-100 text-purple-700 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                                  <Crown size={10}/> 项目经理
                                </span>
                              ) : (
                                <span className="bg-slate-100 text-slate-500 text-[10px] px-2 py-0.5 rounded-full font-bold">
                                  参与
                                </span>
                              )}
                            </div>
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${PROJECT_STATUS[group.project.status as keyof typeof PROJECT_STATUS]?.color}`}>
                              {PROJECT_STATUS[group.project.status as keyof typeof PROJECT_STATUS]?.label}
                            </span>
                          </div>
                          
                          <div className="divide-y divide-slate-100">
                            {group.assignments.map((as: any) => (
                              <div key={as.id} className="p-4 flex items-center justify-between gap-4 hover:bg-white transition-colors">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 mb-1.5">
                                    {as.role === 'owner' ? 
                                      <span className="bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-1"><ShieldCheck size={10}/> 负责</span> : 
                                      <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-1"><UserCircle2 size={10}/> 参与</span>
                                    }
                                    <div className="text-sm font-bold text-slate-700 truncate">{as.sub_projects?.name}</div>
                                  </div>
                                  <div className="text-xs text-slate-400 font-bold flex items-center gap-1">
                                    <Clock size={10}/>
                                    {as.sub_projects?.start_date} ~ {as.sub_projects?.end_date}
                                  </div>
                                </div>
                                
                                <div className="flex flex-col items-end gap-1">
                                  <span className="text-[10px] font-bold text-slate-400">工作进度</span>
                                  <div className="flex items-center gap-1 bg-white border rounded-lg px-2 py-1 shadow-sm w-20">
                                    <input 
                                      type="number" 
                                      className="w-full text-right bg-transparent text-slate-800 text-base font-black outline-none"
                                      defaultValue={as.progress}
                                      onBlur={(e) => updateField('assignments', as.id, { progress: Math.min(100, Math.max(0, parseInt(e.target.value) || 0)) })}
                                    />
                                    <span className="text-xs font-black text-slate-300">%</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
