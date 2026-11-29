import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  sanitizeUserPrivateCreate,
  sanitizeUserProfileCreate,
  sanitizeUserProfileUpdate,
} from '../utils/firestoreSanitizer';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profileReady: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfileReady(false);
        return;
      }

      setProfileReady(false);
      const userPath = `users/${nextUser.uid}`;
      const privatePath = `users/${nextUser.uid}/private/info`;

      try {
        const userRef = doc(db, 'users', nextUser.uid);
        let userSnap;
        try {
          userSnap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, userPath);
        }

        if (!userSnap.exists()) {
          try {
            await setDoc(
              userRef,
              sanitizeUserProfileCreate(
                nextUser.uid,
                nextUser.displayName,
                nextUser.photoURL
              )
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, userPath);
          }
        } else {
          try {
            await updateDoc(
              userRef,
              sanitizeUserProfileUpdate(nextUser.displayName, nextUser.photoURL)
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, userPath);
          }
        }

        const privRef = doc(db, 'users', nextUser.uid, 'private', 'info');
        let privSnap;
        try {
          privSnap = await getDoc(privRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, privatePath);
        }

        if (!privSnap.exists()) {
          try {
            await setDoc(
              privRef,
              sanitizeUserPrivateCreate(nextUser.uid, nextUser.email)
            );
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, privatePath);
          }
        } else {
          const nextEmail = (nextUser.email || '').slice(0, 254);
          if ((privSnap.data()?.email || '') !== nextEmail) {
            try {
              await updateDoc(privRef, {
                email: nextEmail,
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, privatePath);
            }
          }
        }

        if (active) {
          setProfileReady(true);
        }
      } catch (err) {
        if (active) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up was blocked by your browser. Please allow pop-ups to sign in.');
      } else {
        setAuthError(err?.message || 'Unable to sign in with Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signOut(auth);
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to sign out.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        profileReady,
        authBusy,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
