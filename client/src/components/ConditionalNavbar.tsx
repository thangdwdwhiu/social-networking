'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Cookie from "js-cookie"
import Navbar from './Navbar';

const ConditionalNavbar = () => {
  const pathname = usePathname();
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    const token = Cookie
    setHasToken(!!token);
  }, []);

  const isAuthPage = pathname.startsWith('/auth');

  if (isAuthPage) return null;
  if (!hasToken) return null;

  return <Navbar />;
};

export default ConditionalNavbar;