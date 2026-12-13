import { createContext, useContext } from 'react'

/** The signed-in user ({ id, email, name, role }) or null, and a setter. */
export const UserContext = createContext({ user: null, setUser: () => {} })

export const useUser = () => useContext(UserContext)
