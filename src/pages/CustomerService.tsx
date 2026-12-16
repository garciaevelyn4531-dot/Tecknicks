import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SupportModal from '@/components/SupportModal';
import { useAuth } from '@/context/AuthContext';

export default function CustomerService() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(true);

  const fallbackPath = user?.role === 'admin' ? '/admin' : user ? '/dashboard' : '/';

  useEffect(() => {
    if (!open) {
      navigate(fallbackPath, { replace: true });
    }
  }, [fallbackPath, navigate, open]);

  return <SupportModal open={open} onOpenChange={setOpen} />;
}