import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import Layout from '../components/Layout';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { PieChart as PieChartIcon, LogOut, Settings, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, onSnapshot, deleteDoc, doc, addDoc } from 'firebase/firestore';
import { Category } from '../types';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { cn } from '../lib/utils';

export default function Profile() {
  const { user, logout } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'expense' | 'income'>('expense');
  const [isAddOpen, setIsAddOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    const catRef = collection(db, 'users', user.uid, 'categories');
    const unsubscribe = onSnapshot(catRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      setCategories(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'categories'));
    return unsubscribe;
  }, [user]);

  const handleAddCategory = async () => {
    if (!user || !newCatName.trim()) return;
    try {
      await addDoc(collection(db, 'users', user.uid, 'categories'), {
        uid: user.uid,
        name: newCatName,
        type: newCatType,
        isDefault: false
      });
      setNewCatName('');
      setIsAddOpen(false);
      toast.success('分类添加成功');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'categories');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'categories', id));
      toast.success('分类已删除');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'categories');
    }
  };

  return (
    <Layout>
      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="flex items-center justify-between px-2">
          <h2 className="text-2xl font-black text-zinc-900 tracking-tight">个人中心</h2>
          <Button variant="ghost" size="icon" className="rounded-full bg-white shadow-sm border border-zinc-100">
            <Settings className="w-5 h-5 text-zinc-400" />
          </Button>
        </div>

        {/* User Profile Card */}
        <div className="bg-zinc-900 text-white p-8 rounded-[40px] shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 blur-2xl" />
          <div className="relative flex items-center gap-6">
            <Avatar className="h-20 w-20 border-4 border-white/10 shadow-xl">
              <AvatarImage src={user?.photoURL || ''} />
              <AvatarFallback className="bg-zinc-800 text-zinc-400 font-bold text-xl">{user?.displayName?.substring(0, 1)}</AvatarFallback>
            </Avatar>
            <div className="space-y-1">
              <h3 className="text-2xl font-black tracking-tight">{user?.displayName || '用户'}</h3>
              <p className="text-zinc-500 text-xs font-bold uppercase tracking-widest">{user?.email}</p>
            </div>
          </div>
        </div>

        <Button 
          variant="outline" 
          onClick={logout}
          className="w-full h-14 border-2 border-zinc-100 hover:bg-rose-50 hover:border-rose-100 hover:text-rose-600 rounded-[28px] font-black uppercase tracking-widest text-xs transition-all gap-2"
        >
          <LogOut className="w-4 h-4" />
          退出登录
        </Button>

        <p className="text-center text-[10px] text-zinc-300 pt-8 uppercase tracking-widest font-bold">
          轻记账 v1.0.0
        </p>
      </div>

      {/* Add Category Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-md bg-white rounded-[40px] border-none p-8">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black tracking-tight">新增分类</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="flex bg-zinc-100 p-1 rounded-2xl">
              <button
                onClick={() => setNewCatType('expense')}
                className={cn(
                  "flex-1 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
                  newCatType === 'expense' ? "bg-white text-rose-600 shadow-sm" : "text-zinc-500"
                )}
              >
                支出
              </button>
              <button
                onClick={() => setNewCatType('income')}
                className={cn(
                  "flex-1 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
                  newCatType === 'income' ? "bg-white text-emerald-600 shadow-sm" : "text-zinc-500"
                )}
              >
                收入
              </button>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-1">分类名称</Label>
              <Input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="例如：宠物、订阅"
                className="h-14 bg-zinc-50 border-none rounded-2xl focus:ring-2 focus:ring-zinc-900 font-bold"
              />
            </div>
            <Button 
              onClick={handleAddCategory} 
              disabled={!newCatName.trim()}
              className="w-full h-14 bg-zinc-900 hover:bg-zinc-800 text-white rounded-[28px] font-black uppercase tracking-widest text-xs"
            >
              确认添加
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
