import React, { useState, useEffect, useRef } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, where, orderBy, onSnapshot, addDoc, serverTimestamp, getDocs, Timestamp, deleteDoc, doc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { Transaction, Category } from '../types';
import Layout from '../components/Layout';
import { Button } from '../components/ui/button';
import { Plus, Mic, MessageSquare, Trash2, Edit2, Sparkles, Loader2, Send, MicOff, X } from 'lucide-react';
import { Card, CardContent } from '../components/ui/card';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '../constants';
import { cn } from '../lib/utils';
import { recognizeTransaction } from '../services/geminiService';
import { toast } from 'sonner';
import { Input } from '../components/ui/input';

// Speech Recognition Type Definitions
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: any) => void;
  onstart: () => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export default function Home() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Smart Input State
  const [smartInput, setSmartInput] = useState('');
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recognizedData, setRecognizedData] = useState<{
    amount: number;
    type: 'income' | 'expense';
    categoryName: string;
    note: string;
    date?: string;
    categoryId?: string;
  } | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  useEffect(() => {
    if (!user) return;

    // Initialize categories if none exist
    const initCategories = async () => {
      const catRef = collection(db, 'users', user.uid, 'categories');
      const snapshot = await getDocs(catRef);
      if (snapshot.empty) {
        const batch: Promise<any>[] = [];
        [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].forEach(cat => {
          batch.push(addDoc(catRef, { ...cat, uid: user.uid, isDefault: true }));
        });
        await Promise.all(batch);
      }
    };

    initCategories();

    // Listen to transactions
    const transRef = collection(db, 'users', user.uid, 'transactions');
    const q = query(transRef, orderBy('date', 'desc'));
    
    const unsubscribeTrans = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(data);
      setLoading(false);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'transactions'));

    // Listen to categories
    const catRef = collection(db, 'users', user.uid, 'categories');
    const unsubscribeCats = onSnapshot(catRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      setCategories(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'categories'));

    // Initialize Speech Recognition
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'zh-CN';

      recognition.onstart = () => {
        setIsRecording(true);
        toast.info('正在录音...');
      };

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        const transcript = Array.from(event.results)
          .map(result => result[0])
          .map(result => result.transcript)
          .join('');
        setSmartInput(transcript);
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsRecording(false);
        if (event.error === 'not-allowed') {
          toast.error('麦克风权限被拒绝');
        } else {
          toast.error('录音出错，请重试');
        }
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
    }

    return () => {
      unsubscribeTrans();
      unsubscribeCats();
    };
  }, [user]);

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      toast.error('您的浏览器不支持语音识别');
      return;
    }

    if (isRecording) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch (error) {
        console.error('Start recording error:', error);
      }
    }
  };

  const handleSmartSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!smartInput.trim() || !user) return;

    setIsRecognizing(true);
    try {
      const result = await recognizeTransaction(smartInput);
      if (result && typeof result.amount === 'number' && !isNaN(result.amount)) {
        // Try to match category
        const matchedCat = categories.find(c => 
          c.type === result.type && 
          (c.name.includes(result.categoryName) || result.categoryName.includes(c.name))
        );

        // Clean note: remove amount and currency words
        let cleanNote = result.note || '';
        const amountStr = result.amount.toString();
        // Remove the amount number and common currency words
        cleanNote = cleanNote.replace(new RegExp(amountStr, 'g'), '');
        cleanNote = cleanNote.replace(/[元块钱]/g, '');
        cleanNote = cleanNote.trim();

        setRecognizedData({
          ...result,
          note: cleanNote,
          categoryId: matchedCat?.id || 'other',
          categoryName: matchedCat?.name || result.categoryName || '其他'
        });
        toast.success('识别成功，请核对标签');
      } else {
        toast.error('无法识别，请尝试更清晰的描述');
      }
    } catch (error) {
      console.error('Recognition error:', error);
      toast.error('识别出错，请重试');
    } finally {
      setIsRecognizing(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!user || !recognizedData) return;

    try {
      await addDoc(collection(db, 'users', user.uid, 'transactions'), {
        uid: user.uid,
        amount: recognizedData.amount,
        type: recognizedData.type,
        categoryId: recognizedData.categoryId,
        categoryName: recognizedData.categoryName,
        date: recognizedData.date ? Timestamp.fromDate(new Date(recognizedData.date)) : serverTimestamp(),
        note: recognizedData.note,
        createdAt: serverTimestamp(),
      });

      toast.success(`记账成功: ${recognizedData.type === 'expense' ? '支出' : '收入'} ¥${recognizedData.amount}`);
      setSmartInput('');
      setRecognizedData(null);
    } catch (error) {
      console.error('Final submit error:', error);
      toast.error('保存失败');
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'transactions', id));
      toast.success('已删除');
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const totalIncome = transactions
    .filter(t => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  
  const totalExpense = transactions
    .filter(t => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);

  return (
    <Layout>
      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-32">
        {/* Header Summary */}
        <div className="bg-zinc-900 text-white p-8 rounded-[32px] shadow-2xl space-y-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 blur-2xl" />
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-white/5 rounded-full -ml-12 -mb-12 blur-xl" />
          
          <div className="relative space-y-1">
            <p className="text-zinc-400 text-[10px] font-bold uppercase tracking-[0.2em]">本月结余</p>
            <h2 className="text-5xl font-bold tracking-tighter">¥{(totalIncome - totalExpense).toLocaleString()}</h2>
          </div>
          
          <div className="relative grid grid-cols-2 gap-8 pt-6 border-t border-white/10">
            <div className="space-y-1">
              <p className="text-zinc-500 text-[9px] uppercase font-black tracking-widest">总收入</p>
              <p className="text-xl font-bold text-emerald-400">¥{totalIncome.toLocaleString()}</p>
            </div>
            <div className="space-y-1">
              <p className="text-zinc-500 text-[9px] uppercase font-black tracking-widest">总支出</p>
              <p className="text-xl font-bold text-rose-400">¥{totalExpense.toLocaleString()}</p>
            </div>
          </div>
        </div>

        {/* Smart Input Area - Centralized */}
        <div className="relative group">
          <div className="absolute -inset-1 bg-gradient-to-r from-zinc-200 to-zinc-100 rounded-[32px] blur opacity-25 group-hover:opacity-50 transition duration-1000 group-hover:duration-200"></div>
          <div className="relative bg-white p-4 rounded-[32px] shadow-xl border border-zinc-100 space-y-3">
            {!recognizedData ? (
              <div className="relative flex items-center gap-2">
                <div className="flex-1 relative">
                  <Input
                    value={smartInput}
                    onChange={(e) => setSmartInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSmartSubmit()}
                    placeholder="说点什么，比如“中午吃面15元”"
                    className="h-16 pl-6 pr-24 bg-zinc-50 border-none rounded-[24px] focus:ring-2 focus:ring-zinc-900 font-bold text-base shadow-inner"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {smartInput && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setSmartInput('')}
                        className="h-10 w-10 rounded-xl text-zinc-300 hover:text-zinc-900"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={toggleRecording}
                      className={cn(
                        "h-10 w-10 rounded-xl transition-all",
                        isRecording ? "bg-rose-50 text-rose-600 animate-pulse" : "text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
                      )}
                    >
                      <Mic className="w-5 h-5" />
                    </Button>
                    <Button
                      size="icon"
                      onClick={() => handleSmartSubmit()}
                      disabled={isRecognizing || !smartInput.trim()}
                      className="h-10 w-10 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-30"
                    >
                      {isRecognizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between px-2 py-1">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "px-3 py-1.5 rounded-2xl text-xs font-black uppercase tracking-widest",
                    recognizedData.type === 'expense' ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"
                  )}>
                    {recognizedData.type === 'expense' ? '支出' : '收入'}
                  </div>
                  <div className="text-3xl font-black tracking-tighter text-zinc-900">
                    ¥{recognizedData.amount}
                  </div>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={() => setRecognizedData(null)}
                  className="text-zinc-300 hover:text-zinc-900 h-10 w-10 rounded-full"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
            )}

            {!recognizedData && (
              <div className="flex items-center justify-center gap-2 px-2">
                <Sparkles className="w-3 h-3 text-zinc-300" />
                <p className="text-[10px] font-bold text-zinc-300 uppercase tracking-widest">AI 智能识别中</p>
              </div>
            )}

            {/* Recognition Confirmation UI */}
            {recognizedData && (
              <div className="pt-4 border-t border-zinc-100 space-y-6 animate-in slide-in-from-top-2 duration-300">
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">选择分类标签</p>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={async () => {
                        const name = prompt('输入新分类名称');
                        if (name && user) {
                          await addDoc(collection(db, 'users', user.uid, 'categories'), {
                            uid: user.uid,
                            name,
                            type: recognizedData.type,
                            isDefault: false
                          });
                          toast.success('分类已添加');
                        }
                      }}
                      className="h-6 text-[9px] font-black uppercase tracking-widest text-zinc-400 hover:text-zinc-900"
                    >
                      <Plus className="w-3 h-3 mr-1" /> 新增
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {categories
                      .filter(c => c.type === recognizedData.type)
                      .map(cat => (
                        <div key={cat.id} className="group relative">
                          <button
                            onClick={() => setRecognizedData({
                              ...recognizedData,
                              categoryId: cat.id,
                              categoryName: cat.name
                            })}
                            className={cn(
                              "px-4 py-2 rounded-2xl text-xs font-bold transition-all border",
                              recognizedData.categoryId === cat.id
                                ? "bg-zinc-900 border-zinc-900 text-white shadow-xl scale-105 z-10"
                                : "bg-zinc-50 border-transparent text-zinc-500 hover:bg-zinc-100"
                            )}
                          >
                            {cat.name}
                          </button>
                          {!cat.isDefault && (
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (confirm(`确定删除分类 "${cat.name}" 吗？`)) {
                                  await deleteDoc(doc(db, 'users', user.uid, 'categories', cat.id));
                                  toast.success('分类已删除');
                                }
                              }}
                              className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 text-white rounded-full flex items-center justify-center shadow-md z-20"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="bg-zinc-50 rounded-2xl px-4 py-3">
                    <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest mb-1">备注信息</p>
                    <input 
                      value={recognizedData.note}
                      onChange={(e) => setRecognizedData({...recognizedData, note: e.target.value})}
                      className="bg-transparent border-none p-0 w-full text-sm font-bold focus:ring-0 text-zinc-900"
                      placeholder="添加备注..."
                    />
                  </div>
                  <Button 
                    onClick={handleFinalSubmit}
                    className="w-full h-14 bg-zinc-900 text-white rounded-[24px] font-black uppercase tracking-widest text-xs shadow-2xl hover:bg-zinc-800 transition-all active:scale-95"
                  >
                    确认并保存记录
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Transaction List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-2">
            <h3 className="font-black text-zinc-900 text-lg tracking-tight">最近记录</h3>
            <div className="bg-zinc-100 px-3 py-1 rounded-full">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">{transactions.length} 条记录</span>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <div className="w-8 h-8 border-4 border-zinc-200 border-t-zinc-900 rounded-full animate-spin" />
              <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">加载中</p>
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-[32px] border-2 border-dashed border-zinc-100">
              <div className="bg-zinc-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <MessageSquare className="w-6 h-6 text-zinc-300" />
              </div>
              <p className="text-zinc-400 text-sm font-medium">还没有记账记录<br/>快去记一笔吧</p>
            </div>
          ) : (
            <div className="space-y-3">
              {transactions.map((t, i) => (
                <Card 
                  key={t.id} 
                  className="border-none shadow-[0_4px_20px_rgba(0,0,0,0.02)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.04)] transition-all active:scale-[0.98] bg-white rounded-3xl overflow-hidden group"
                  style={{ animationDelay: `${i * 50}ms` }}
                >
                  <CardContent className="p-5 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "w-12 h-12 rounded-2xl flex items-center justify-center transition-transform group-hover:rotate-6",
                        t.type === 'income' ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
                      )}>
                        <span className="text-sm font-black">{t.categoryName.substring(0, 1)}</span>
                      </div>
                      <div className="space-y-0.5">
                        <p className="font-bold text-zinc-900 tracking-tight">{t.categoryName}</p>
                        <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-tighter">
                          {format(t.date instanceof Timestamp ? t.date.toDate() : new Date(t.date), 'MM-dd HH:mm', { locale: zhCN })}
                          {t.note && <span className="text-zinc-300 mx-1">|</span>}
                          {t.note && <span className="normal-case tracking-normal text-zinc-500">{t.note}</span>}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <p className={cn(
                        "font-black text-xl tracking-tighter",
                        t.type === 'income' ? "text-emerald-600" : "text-zinc-900"
                      )}>
                        {t.type === 'income' ? '+' : '-'}{t.amount.toLocaleString()}
                      </p>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDelete(t.id)}
                        className="h-8 w-8 rounded-full text-zinc-300 hover:text-rose-500 hover:bg-rose-50 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
