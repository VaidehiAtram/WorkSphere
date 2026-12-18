const createUserController = (authService, userService) => ({
  create: async (req, res) => {
    const user = await authService.createUser(req.body, req.user._id ?? req.user.id);
    res.status(201).json({ success: true, data: { user } });
  },
  list: async (req, res) => {
    const result = await userService.list(req.user, req.validatedQuery);
    res.status(200).json({ success: true, data: result });
  },
  getSelf: async (req, res) => {
    const user = await userService.getSelf(req.user);
    res.status(200).json({ success: true, data: { user } });
  },
  updateSelf: async (req, res) => {
    const user = await userService.updateSelf(req.user, req.body);
    res.status(200).json({ success: true, data: { user } });
  },
  getById: async (req, res) => {
    const user = await userService.getById(req.user, req.params.id);
    res.status(200).json({ success: true, data: { user } });
  },
  updateByAdmin: async (req, res) => {
    const user = await userService.updateByAdmin(req.params.id, req.body);
    res.status(200).json({ success: true, data: { user } });
  },
  setStatus: async (req, res) => {
    const user = await userService.setStatus(req.user, req.params.id, req.body.isActive);
    res.status(200).json({ success: true, data: { user } });
  }
});

export default createUserController;
