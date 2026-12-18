const createUserController = (authService) => ({
  create: async (req, res) => {
    const user = await authService.createUser(req.body, req.user._id ?? req.user.id);
    res.status(201).json({ success: true, data: { user } });
  }
});

export default createUserController;
