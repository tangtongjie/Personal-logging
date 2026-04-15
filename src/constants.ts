import { Category } from './types';

export const DEFAULT_EXPENSE_CATEGORIES: Partial<Category>[] = [
  { name: '餐饮美食', icon: 'Utensils', type: 'expense' },
  { name: '交通出行', icon: 'Bus', type: 'expense' },
  { name: '日常购物', icon: 'ShoppingBag', type: 'expense' },
  { name: '房租水电', icon: 'Home', type: 'expense' },
  { name: '通讯话费', icon: 'Phone', type: 'expense' },
  { name: '医疗健康', icon: 'HeartPulse', type: 'expense' },
  { name: '休闲娱乐', icon: 'Gamepad2', type: 'expense' },
  { name: '人情往来', icon: 'Users', type: 'expense' },
  { name: '教育培训', icon: 'GraduationCap', type: 'expense' },
  { name: '其他支出', icon: 'MoreHorizontal', type: 'expense' },
];

export const DEFAULT_INCOME_CATEGORIES: Partial<Category>[] = [
  { name: '工资薪资', icon: 'Wallet', type: 'income' },
  { name: '奖金福利', icon: 'Gift', type: 'income' },
  { name: '兼职副业', icon: 'Briefcase', type: 'income' },
  { name: '理财收益', icon: 'TrendingUp', type: 'income' },
  { name: '红包礼金', icon: 'Mail', type: 'income' },
  { name: '其他收入', icon: 'PlusCircle', type: 'income' },
];
