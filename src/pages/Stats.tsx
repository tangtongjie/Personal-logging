import { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, orderBy, onSnapshot, Timestamp } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { Transaction } from '../types';
import Layout from '../components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { PieChart as PieChartIcon } from 'lucide-react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';

import { cn } from '../lib/utils';

const COLORS = ['#18181b', '#71717a', '#a1a1aa', '#d4d4d8', '#e4e4e7', '#f4f4f5'];

export default function Stats() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [analysisType, setAnalysisType] = useState<'expense' | 'income'>('expense');

  useEffect(() => {
    if (!user) return;

    const transRef = collection(db, 'users', user.uid, 'transactions');
    const q = query(transRef, orderBy('date', 'asc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'transactions'));

    return unsubscribe;
  }, [user]);

  // Filter by period (current month for now)
  const now = new Date();
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  
  const currentMonthTrans = transactions.filter(t => {
    const d = t.date instanceof Timestamp ? t.date.toDate() : new Date(t.date);
    return d >= monthStart && d <= monthEnd;
  });

  // Pie Chart Data (By Category)
  const dataByCategory = currentMonthTrans
    .filter(t => t.type === analysisType)
    .reduce((acc: any, t) => {
      acc[t.categoryName] = (acc[t.categoryName] || 0) + t.amount;
      return acc;
    }, {});

  const pieData = Object.keys(dataByCategory).map(name => ({
    name,
    value: dataByCategory[name]
  })).sort((a, b) => b.value - a.value);

  // Bar Chart Data (Daily Spending)
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const barData = days.map(day => {
    const dayTrans = currentMonthTrans.filter(t => {
      const d = t.date instanceof Timestamp ? t.date.toDate() : new Date(t.date);
      return isSameDay(d, day);
    });
    return {
      date: format(day, 'dd'),
      支出: dayTrans.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0),
      收入: dayTrans.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0),
    };
  });

  const totalIncome = currentMonthTrans.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = currentMonthTrans.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);

  return (
    <Layout>
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="flex items-center justify-between px-2">
          <h2 className="text-2xl font-black text-zinc-900 tracking-tight">收支统计</h2>
          <Tabs value={period} onValueChange={(v: any) => setPeriod(v)}>
            <TabsList className="bg-zinc-100 rounded-xl p-1 h-9">
              <TabsTrigger value="month" className="rounded-lg text-[10px] font-bold uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:shadow-sm">本月</TabsTrigger>
              <TabsTrigger value="year" className="rounded-lg text-[10px] font-bold uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:shadow-sm">全年</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-4">
          <Card className="border-none shadow-[0_4px_20px_rgba(0,0,0,0.02)] bg-white rounded-[32px]">
            <CardContent className="p-6 space-y-2">
              <p className="text-[9px] font-black text-zinc-400 uppercase tracking-widest">本月收入</p>
              <p className="text-2xl font-black text-emerald-600 tracking-tighter">¥{totalIncome.toLocaleString()}</p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-[0_4px_20px_rgba(0,0,0,0.02)] bg-white rounded-[32px]">
            <CardContent className="p-6 space-y-2">
              <p className="text-[9px] font-black text-zinc-400 uppercase tracking-widest">本月支出</p>
              <p className="text-2xl font-black text-rose-600 tracking-tighter">¥{totalExpense.toLocaleString()}</p>
            </CardContent>
          </Card>
        </div>

        {/* Pie Chart */}
        <Card className="border-none shadow-[0_4px_20px_rgba(0,0,0,0.02)] bg-white rounded-[40px] overflow-hidden">
          <CardHeader className="pb-0 px-8 pt-8 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-black text-zinc-400 uppercase tracking-widest">
              {analysisType === 'expense' ? '支出占比' : '收入占比'}
            </CardTitle>
            <div className="flex bg-zinc-100 p-1 rounded-xl">
              <button
                onClick={() => setAnalysisType('expense')}
                className={cn(
                  "px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all",
                  analysisType === 'expense' ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-400"
                )}
              >
                支出
              </button>
              <button
                onClick={() => setAnalysisType('income')}
                className={cn(
                  "px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all",
                  analysisType === 'income' ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-400"
                )}
              >
                收入
              </button>
            </div>
          </CardHeader>
          <CardContent className="h-[320px] p-4">
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={90}
                    paddingAngle={8}
                    dataKey="value"
                    stroke="none"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ borderRadius: '24px', border: 'none', boxShadow: '0 10px 40px rgba(0,0,0,0.1)', padding: '12px 16px' }}
                    itemStyle={{ fontWeight: 'bold', fontSize: '12px' }}
                  />
                  <Legend verticalAlign="bottom" height={48} iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold', paddingTop: '20px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-zinc-300 space-y-2">
                <PieChartIcon className="w-8 h-8 opacity-20" />
                <p className="text-xs font-bold uppercase tracking-widest">暂无{analysisType === 'expense' ? '支出' : '收入'}数据</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Bar Chart */}
        <Card className="border-none shadow-[0_4px_20px_rgba(0,0,0,0.02)] bg-white rounded-[40px] overflow-hidden">
          <CardHeader className="pb-0 px-8 pt-8">
            <CardTitle className="text-xs font-black text-zinc-400 uppercase tracking-widest">每日趋势</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px] p-6">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData}>
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#d4d4d8', fontWeight: 'bold' }} />
                <YAxis hide />
                <Tooltip 
                  cursor={{ fill: '#f8f8f8', radius: 8 }}
                  contentStyle={{ borderRadius: '24px', border: 'none', boxShadow: '0 10px 40px rgba(0,0,0,0.1)', padding: '12px 16px' }}
                />
                <Bar dataKey="支出" fill="#18181b" radius={[6, 6, 6, 6]} barSize={8} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
