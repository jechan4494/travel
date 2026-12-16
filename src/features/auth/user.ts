import { createContext, useContext } from 'react';

export const User = createContext('');
export const useUser = () => useContext(User);
