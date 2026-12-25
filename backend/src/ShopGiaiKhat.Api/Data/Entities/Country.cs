namespace ShopGiaiKhat.Api.Data.Entities;

public class Country
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;

    public ICollection<Brand> Brands { get; set; } = new List<Brand>();
}
